begin;
-- The first seven dates and question IDs remain unchanged. New clients rotate 365 stable IDs.
create function between_us_private.daily_status_v2(expected_pair uuid) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date; result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 select jsonb_build_object('day',d,'question',((d-date '2026-12-02')%365+365)%365,'mine',a.answer,'partner',case when a.answer is not null then b.answer else null end,'revealed',a.answer is not null and b.answer is not null)
 into result from between_us_private.pairs p
 left join between_us_private.daily_answers a on a.pair_id=p.id and a.author_id=u and a.day=d
 left join between_us_private.daily_answers b on b.pair_id=p.id and b.author_id=case when p.user_a=u then p.user_b else p.user_a end and b.day=d
 where p.id=expected_pair and u in(p.user_a,p.user_b);
 if result is null then raise exception 'PAIR_UNAVAILABLE';end if;
 return result;
end;$$;
create function between_us_private.daily_submit_v2(expected_pair uuid,expected_day date,expected_question integer,body text) returns void
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d or expected_question is distinct from ((d-date '2026-12-02')%365+365)%365 then raise exception 'DAY_CHANGED';end if;
 if body is null or char_length(btrim(body)) not between 1 and 1000 then raise exception 'INVALID_ANSWER';end if;
 insert into between_us_private.daily_answers(pair_id,author_id,day,answer) values(expected_pair,u,d,btrim(body))
 on conflict(pair_id,author_id,day) do update set answer=excluded.answer;
end;$$;
create or replace function between_us_private.daily_status(expected_pair uuid) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date; result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 if d>=date '2026-12-09' then raise exception 'DAY_CHANGED';end if;
 select jsonb_build_object('day',d,'question',((d-date '2026-12-02')%7+7)%7,'mine',a.answer,'partner',case when a.answer is not null then b.answer else null end,'revealed',a.answer is not null and b.answer is not null)
 into result from between_us_private.pairs p
 left join between_us_private.daily_answers a on a.pair_id=p.id and a.author_id=u and a.day=d
 left join between_us_private.daily_answers b on b.pair_id=p.id and b.author_id=case when p.user_a=u then p.user_b else p.user_a end and b.day=d
 where p.id=expected_pair and u in(p.user_a,p.user_b);
 if result is null then raise exception 'PAIR_UNAVAILABLE';end if;
 return result;
end;$$;
create or replace function between_us_private.daily_submit(expected_pair uuid,expected_day date,body text) returns void
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if d>=date '2026-12-09' or expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 if body is null or char_length(btrim(body)) not between 1 and 1000 then raise exception 'INVALID_ANSWER';end if;
 insert into between_us_private.daily_answers(pair_id,author_id,day,answer) values(expected_pair,u,d,btrim(body))
 on conflict(pair_id,author_id,day) do update set answer=excluded.answer;
end;$$;
revoke all on function between_us_private.daily_status_v2(uuid) from public,anon,authenticated;
grant execute on function between_us_private.daily_status_v2(uuid) to authenticated;
revoke all on function between_us_private.daily_submit_v2(uuid,date,integer,text) from public,anon,authenticated;
grant execute on function between_us_private.daily_submit_v2(uuid,date,integer,text) to authenticated;
create function public.between_us_daily_status_v2(expected_pair uuid) returns jsonb language plpgsql stable security invoker set search_path='' as $$ begin return between_us_private.daily_status_v2(expected_pair);end;$$;
create function public.between_us_daily_submit_v2(expected_pair uuid,expected_day date,expected_question integer,body text) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.daily_submit_v2(expected_pair,expected_day,expected_question,body);return;end;$$;
revoke all on function public.between_us_daily_status_v2(uuid) from public,anon,authenticated;
grant execute on function public.between_us_daily_status_v2(uuid) to authenticated;
revoke all on function public.between_us_daily_submit_v2(uuid,date,integer,text) from public,anon,authenticated;
grant execute on function public.between_us_daily_submit_v2(uuid,date,integer,text) to authenticated;
commit;
