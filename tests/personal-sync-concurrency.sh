#!/usr/bin/env bash
set -euo pipefail
# Isolated CI PostgreSQL only. Never connect to production.
db=postgresql:///personal_sync_qa
psql "$db" -v ON_ERROR_STOP=1 <<'SQL'
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
grant usage on schema auth to authenticated;
create schema between_us_private;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
SQL
for f in personal_records_schema personal_generation_guard personal_atomic_erase_staged personal_erase_wrapper_staged; do psql "$db" -v ON_ERROR_STOP=1 -f "database/$f.sql" >/dev/null; done
a=00000000-0000-4000-8000-000000000001
b=00000000-0000-4000-8000-000000000002
# First transaction erases, second transaction waits at the owner fence and must reject stale insertion.
psql "$db" -v ON_ERROR_STOP=1 <<SQL >/dev/null
insert into public.between_us_personal_records(user_id,kind,record_id,payload,generation) values ('$a','journal','first','{}',1),('$b','journal','other','{}',1);
SQL
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
psql "$db" -v ON_ERROR_STOP=1 >"$tmp/erase" 2>&1 <<SQL &
begin;
select set_config('request.jwt.claims','{"sub":"$a","is_anonymous":false}',true);
select * from public.between_us_erase_personal_generation(1,true);
select pg_sleep(3);
commit;
SQL
pid=$!
# Observe the advisory lock before starting competing transaction.
ready=0
for i in $(seq 1 50); do
 if [ "$(psql "$db" -Atc "select count(*) from pg_locks where locktype='advisory' and granted")" -gt 0 ]; then ready=1; break; fi
 sleep .05
done
test "$ready" = 1
if psql "$db" -v ON_ERROR_STOP=1 >"$tmp/stale" 2>&1 <<SQL
insert into public.between_us_personal_records(user_id,kind,record_id,payload,generation) values ('$a','journal','stale','{}',1);
SQL
then echo 'Stale write unexpectedly accepted'; exit 1; fi
grep -q PERSONAL_STALE_GENERATION "$tmp/stale"
wait "$pid"
test "$(psql "$db" -Atc "select count(*) from public.between_us_personal_records where user_id='$a' and payload is null and generation=2")" = 1
test "$(psql "$db" -Atc "select count(*) from public.between_us_personal_records where user_id='$b' and payload is not null and generation=1")" = 1
echo 'PASS isolated PostgreSQL concurrent erase and stale insert fence'
