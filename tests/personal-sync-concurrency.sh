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

# Reverse order: writer obtains the owner fence first. Erase must include
# the newly committed payload, even if it did not exist when erase started.
psql "$db" -v ON_ERROR_STOP=1 >"$tmp/writer" 2>&1 <<SQL &
begin;
insert into public.between_us_personal_records(user_id,kind,record_id,payload,generation) values ('$a','journal','new-before-erase','{}',2);
select pg_sleep(3);
commit;
SQL
pid=$!
ready=0
for i in $(seq 1 50); do
 if [ "$(psql "$db" -Atc "select count(*) from pg_locks where locktype='advisory' and granted")" -gt 0 ]; then ready=1; break; fi
 sleep .05
done
test "$ready" = 1
psql "$db" -v ON_ERROR_STOP=1 >"$tmp/reverse-erase" 2>&1 <<SQL
begin;
select set_config('request.jwt.claims','{"sub":"$a","is_anonymous":false}',true);
select * from public.between_us_erase_personal_generation(2,true);
commit;
SQL
wait "$pid"
test "$(psql "$db" -Atc "select count(*) from public.between_us_personal_records where user_id='$a' and record_id='new-before-erase' and payload is null and generation=3 and revision=2")" = 1
echo 'PASS isolated PostgreSQL write-before-erase ordering'
# Concurrent UPDATE holds row lock first; owner fence is held by erase.
# PostgreSQL must abort one transaction rather than permit resurrection.
psql "$db" -v ON_ERROR_STOP=1 <<SQL >/dev/null
insert into public.between_us_personal_records(user_id,kind,record_id,payload,generation) values ('$a','journal','update-race','{}',3);
SQL
psql "$db" -v ON_ERROR_STOP=1 >"$tmp/race-writer" 2>&1 <<SQL &
begin;
select record_id from public.between_us_personal_records where user_id='$a' and record_id='update-race' for update;
select pg_sleep(3);
update public.between_us_personal_records set payload='{"edited":true}',revision=2,generation=3 where user_id='$a' and record_id='update-race';
commit;
SQL
writer=$!
# Wait until the writer has actually acquired its row lock.
# Probe NOWAIT in a separate connection, which releases immediately on success.
ready=0
for i in $(seq 1 50); do
 if ! psql "$db" -v ON_ERROR_STOP=1 -Atc "select record_id from public.between_us_personal_records where user_id='$a' and record_id='update-race' for update nowait" >"$tmp/probe" 2>&1; then
  grep -q 'could not obtain lock' "$tmp/probe"; ready=1; break
 fi
 sleep .05
done
test "$ready" = 1
psql "$db" -v ON_ERROR_STOP=1 >"$tmp/race-erase" 2>&1 <<SQL &
begin;
select set_config('request.jwt.claims','{"sub":"$a","is_anonymous":false}',true);
select * from public.between_us_erase_personal_generation(3,true);
commit;
SQL
eraser=$!
ws=0; es=0
wait "$writer" || ws=$?
wait "$eraser" || es=$?
# If erase lost the deadlock, retry with its unchanged expected generation.
if [ "$es" != 0 ]; then
 grep -q 'deadlock detected' "$tmp/race-erase"
 test "$ws" = 0
 psql "$db" -v ON_ERROR_STOP=1 <<SQL >/dev/null
begin;
select set_config('request.jwt.claims','{"sub":"$a","is_anonymous":false}',true);
select * from public.between_us_erase_personal_generation(3,true);
commit;
SQL
else
 test "$ws" != 0
 grep -Eq 'deadlock detected|PERSONAL_STALE_GENERATION|PERSONAL_RECORD_DELETED|PERSONAL_REVISION_CONFLICT' "$tmp/race-writer"
fi
test "$(psql "$db" -Atc "select generation from public.between_us_personal_generations where user_id='$a'")" = 4
test "$(psql "$db" -Atc "select count(*) from public.between_us_personal_records where user_id='$a' and payload is not null")" = 0
test "$(psql "$db" -Atc "select count(*) from public.between_us_personal_records where user_id='$b' and payload is not null and generation=1")" = 1
echo 'PASS isolated PostgreSQL concurrent update/erase conflict and retry'
