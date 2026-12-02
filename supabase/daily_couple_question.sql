begin;
create table between_us_private.daily_answers (
 pair_id uuid not null references between_us_private.pairs(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 answer text not null check(char_length(btrim(answer)) between 1 and 1000),
 primary key(pair_id,author_id,day)
);
alter table between_us_private.daily_answers enable row level security;
revoke all on between_us_private.daily_answers from public,anon,authenticated;
create function between_us_private.daily_status(expected_pair uuid) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date; result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 select jsonb_build_object('day',d,'question',((d-date '2026-12-02')%7+7)%7,'mine',a.answer,'partner',case when a.answer is not null then b.answer else null end,'revealed',a.answer is not null and b.answer is not null)
 into result from between_us_private.pairs p
 left join between_us_private.daily_answers a on a.pair_id=p.id and a.author_id=u and a.day=d
 left join between_us_private.daily_answers b on b.pair_id=p.id and b.author_id=case when p.user_a=u then p.user_b else p.user_a end and b.day=d
 where p.id=expected_pair and u in(p.user_a,p.user_b);
 if result is null then raise exception 'PAIR_UNAVAILABLE';end if;
 return result;
end;$$;
create function between_us_private.daily_submit(expected_pair uuid,expected_day date,body text) returns void
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 if body is null or char_length(btrim(body)) not between 1 and 1000 then raise exception 'INVALID_ANSWER';end if;
 insert into between_us_private.daily_answers(pair_id,author_id,day,answer) values(expected_pair,u,d,btrim(body))
 on conflict(pair_id,author_id,day) do update set answer=excluded.answer;
end;$$;
create function between_us_private.daily_withdraw(expected_pair uuid,expected_day date) returns void
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 delete from between_us_private.daily_answers a where a.pair_id=expected_pair and a.author_id=u and a.day=d;
end;$$;
revoke all on function between_us_private.daily_status(uuid) from public,anon,authenticated;
grant execute on function between_us_private.daily_status(uuid) to authenticated;
create function public.between_us_daily_status(expected_pair uuid) returns jsonb language plpgsql security invoker set search_path='' as $$ begin return between_us_private.daily_status(expected_pair);  end;$$;
revoke all on function public.between_us_daily_status(uuid) from public,anon,authenticated;
grant execute on function public.between_us_daily_status(uuid) to authenticated;
revoke all on function between_us_private.daily_submit(uuid,date,text) from public,anon,authenticated;
grant execute on function between_us_private.daily_submit(uuid,date,text) to authenticated;
create function public.between_us_daily_submit(expected_pair uuid,expected_day date,body text) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.daily_submit(expected_pair,expected_day,body); return; end;$$;
revoke all on function public.between_us_daily_submit(uuid,date,text) from public,anon,authenticated;
grant execute on function public.between_us_daily_submit(uuid,date,text) to authenticated;
revoke all on function between_us_private.daily_withdraw(uuid,date) from public,anon,authenticated;
grant execute on function between_us_private.daily_withdraw(uuid,date) to authenticated;
create function public.between_us_daily_withdraw(expected_pair uuid,expected_day date) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.daily_withdraw(expected_pair,expected_day); return; end;$$;
revoke all on function public.between_us_daily_withdraw(uuid,date) from public,anon,authenticated;
grant execute on function public.between_us_daily_withdraw(uuid,date) to authenticated;
commit;