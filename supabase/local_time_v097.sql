begin;
alter table between_us_private.pairs add column couple_zone text;
-- Existing pairs keep UTC until explicitly configured. New pairs use the inviter's saved home zone.
create function between_us_private.valid_zone(z text) returns boolean language sql stable set search_path='' as $$ select coalesce(length(z)<=100 and exists(select 1 from pg_catalog.pg_timezone_names where name=z),false) $$;
revoke all on function between_us_private.valid_zone(text) from public,anon,authenticated;
create function between_us_private.pair_day(expected_pair uuid) returns date language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); z text;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 select coalesce(p.couple_zone,'UTC') into z from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b);
 if z is null then raise exception 'PAIR_UNAVAILABLE';end if;
 return (now() at time zone z)::date;
end;$$;
revoke all on function between_us_private.pair_day(uuid) from public,anon,authenticated;
create function between_us_private.pair_status_v2() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); r jsonb; m jsonb; z text;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 r:=between_us_private.between_us_pair_status();
 select raw_user_meta_data into m from auth.users where id=u;
 select p.couple_zone into z from between_us_private.pairs p where p.id=(r->>'pair_id')::uuid and u in(p.user_a,p.user_b);
 return r||jsonb_build_object('couple_zone',z,'personal_mode',case when m->>'time_mode'='manual' and between_us_private.valid_zone(m->>'home_zone') then 'manual' else 'auto' end,'personal_zone',case when between_us_private.valid_zone(m->>'home_zone') then m->>'home_zone' else 'UTC' end,'server_now',now());
end;$$;
revoke all on function between_us_private.pair_status_v2() from public,anon,authenticated;
grant execute on function between_us_private.pair_status_v2() to authenticated;
create function public.between_us_pair_status_v2() returns jsonb language sql stable security invoker set search_path='' as $$ select between_us_private.pair_status_v2() $$;
revoke all on function public.between_us_pair_status_v2() from public,anon,authenticated;
grant execute on function public.between_us_pair_status_v2() to authenticated;
create function between_us_private.pair_clock_set(expected_pair uuid,expected_zone text,chosen_zone text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); z text;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 if not between_us_private.valid_zone(chosen_zone) then raise exception 'ZONE_INVALID';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 select p.couple_zone into z from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b);
 if not found then raise exception 'PAIR_UNAVAILABLE';end if;
 if z is distinct from expected_zone then raise exception 'CLOCK_CHANGED';end if;
 update between_us_private.pairs set couple_zone=chosen_zone where id=expected_pair;
end;$$;
revoke all on function between_us_private.pair_clock_set(uuid,text,text) from public,anon,authenticated;
grant execute on function between_us_private.pair_clock_set(uuid,text,text) to authenticated;
create function public.between_us_pair_clock_set(expected_pair uuid,expected_zone text,chosen_zone text) returns void language sql security invoker set search_path='' as $$ select between_us_private.pair_clock_set(expected_pair,expected_zone,chosen_zone) $$;
revoke all on function public.between_us_pair_clock_set(uuid,text,text) from public,anon,authenticated;
grant execute on function public.between_us_pair_clock_set(uuid,text,text) to authenticated;
CREATE OR REPLACE FUNCTION between_us_private.daily_status(expected_pair uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date:=between_us_private.pair_day(expected_pair); result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 if (d<date '2026-12-02' or d>=date '2026-12-09') then raise exception 'DAY_CHANGED';end if;
 select jsonb_build_object('day',d,'question',((d-date '2026-12-02')%7+7)%7,'mine',a.answer,'partner',case when a.answer is not null then b.answer else null end,'revealed',a.answer is not null and b.answer is not null)
 into result from between_us_private.pairs p
 left join between_us_private.daily_answers a on a.pair_id=p.id and a.author_id=u and a.day=d
 left join between_us_private.daily_answers b on b.pair_id=p.id and b.author_id=case when p.user_a=u then p.user_b else p.user_a end and b.day=d
 where p.id=expected_pair and u in(p.user_a,p.user_b);
 if result is null then raise exception 'PAIR_UNAVAILABLE';end if;
 return result;
end;$function$;
CREATE OR REPLACE FUNCTION between_us_private.daily_status_v2(expected_pair uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date:=between_us_private.pair_day(expected_pair); result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 select jsonb_build_object('day',d,'question',((d-date '2026-12-02')%365+365)%365,'mine',a.answer,'partner',case when a.answer is not null then b.answer else null end,'revealed',a.answer is not null and b.answer is not null)
 into result from between_us_private.pairs p
 left join between_us_private.daily_answers a on a.pair_id=p.id and a.author_id=u and a.day=d
 left join between_us_private.daily_answers b on b.pair_id=p.id and b.author_id=case when p.user_a=u then p.user_b else p.user_a end and b.day=d
 where p.id=expected_pair and u in(p.user_a,p.user_b);
 if result is null then raise exception 'PAIR_UNAVAILABLE';end if;
 return result;
end;$function$;
CREATE OR REPLACE FUNCTION between_us_private.daily_submit(expected_pair uuid, expected_day date, body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 d:=between_us_private.pair_day(expected_pair);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if (d<date '2026-12-02' or d>=date '2026-12-09') or expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 if body is null or char_length(btrim(body)) not between 1 and 1000 then raise exception 'INVALID_ANSWER';end if;
 insert into between_us_private.daily_answers(pair_id,author_id,day,answer) values(expected_pair,u,d,btrim(body))
 on conflict(pair_id,author_id,day) do update set answer=excluded.answer;
end;$function$;
CREATE OR REPLACE FUNCTION between_us_private.daily_submit_v2(expected_pair uuid, expected_day date, expected_question integer, body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 d:=between_us_private.pair_day(expected_pair);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d or expected_question is distinct from ((d-date '2026-12-02')%365+365)%365 then raise exception 'DAY_CHANGED';end if;
 if body is null or char_length(btrim(body)) not between 1 and 1000 then raise exception 'INVALID_ANSWER';end if;
 insert into between_us_private.daily_answers(pair_id,author_id,day,answer) values(expected_pair,u,d,btrim(body))
 on conflict(pair_id,author_id,day) do update set answer=excluded.answer;
end;$function$;
CREATE OR REPLACE FUNCTION between_us_private.daily_withdraw(expected_pair uuid, expected_day date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 d:=between_us_private.pair_day(expected_pair);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 delete from between_us_private.daily_answers a where a.pair_id=expected_pair and a.author_id=u and a.day=d;
end;$function$;
CREATE OR REPLACE FUNCTION between_us_private.between_us_accept_invite(invitation text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid := auth.uid(); inviter uuid; pair_id uuid;
begin
  if u is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  if invitation is null or invitation !~ '^[0-9a-f]{64}$' then raise exception 'INVALID_INVITE'; end if;
  perform pg_catalog.pg_advisory_xact_lock(427190240);
  select i.owner_id into inviter from between_us_private.invites i
    where i.token_hash=pg_catalog.sha256(pg_catalog.convert_to(invitation,'UTF8')) and i.expires_at>now();
  if inviter is null or inviter=u then raise exception 'INVALID_INVITE'; end if;
  if exists(select 1 from between_us_private.pairs p where p.user_a in (u,inviter) or p.user_b in (u,inviter)) then
    raise exception 'PAIR_UNAVAILABLE';
  end if;
  insert into between_us_private.pairs(user_a,user_b,couple_zone) values(inviter,u,(select case when between_us_private.valid_zone(raw_user_meta_data->>'home_zone') then raw_user_meta_data->>'home_zone' else null end from auth.users where id=inviter)) returning id into pair_id;
  delete from between_us_private.invites i where i.owner_id in(u,inviter);
  return pair_id;
end;
$function$;
CREATE OR REPLACE FUNCTION between_us_private.emotional_share(expected_pair uuid, expected_day date, selected_mood integer, selected_needs integer[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 d:=between_us_private.pair_day(expected_pair);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 if selected_mood is null or selected_mood not between 0 and 4 or selected_needs is null or cardinality(selected_needs)>6 or coalesce(array_ndims(selected_needs),1)<>1 or not (selected_needs <@ array[0,1,2,3,4,5]) or array_position(selected_needs,null::integer) is not null then raise exception 'INVALID_CHECKIN';end if;
 insert into between_us_private.emotional_checkins(pair_id,author_id,day,mood,needs,updated_at)
 values(expected_pair,u,d,selected_mood,array(select distinct n from unnest(selected_needs) n order by n),now())
 on conflict(pair_id,author_id) do update set day=excluded.day,mood=excluded.mood,needs=excluded.needs,updated_at=excluded.updated_at,relationship='{}'::integer[];
end;$function$;
CREATE OR REPLACE FUNCTION between_us_private.emotional_share_v2(expected_pair uuid, expected_day date, selected_mood integer, selected_needs integer[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 d:=between_us_private.pair_day(expected_pair);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 if selected_mood is null or selected_mood not in (3,5,2,1,6) or selected_needs is null or cardinality(selected_needs)>8 or coalesce(array_ndims(selected_needs),1)<>1 or not (selected_needs <@ array[2,0,9,4,3,6,7,8]) or array_position(selected_needs,null::integer) is not null then raise exception 'INVALID_CHECKIN';end if;
 insert into between_us_private.emotional_checkins(pair_id,author_id,day,mood,needs,updated_at)
 values(expected_pair,u,d,selected_mood,array(select distinct n from unnest(selected_needs) n order by n),now())
 on conflict(pair_id,author_id) do update set day=excluded.day,mood=excluded.mood,needs=excluded.needs,updated_at=excluded.updated_at,relationship='{}'::integer[];
end;$function$;
CREATE OR REPLACE FUNCTION between_us_private.emotional_share_v3(expected_pair uuid, expected_day date, selected_mood integer, selected_needs integer[], selected_relationship integer[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 d:=between_us_private.pair_day(expected_pair);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 if selected_mood is null or selected_mood not in (3,5,2,1,6) or selected_needs is null or cardinality(selected_needs)>8 or coalesce(array_ndims(selected_needs),1)<>1 or not (selected_needs <@ array[2,0,9,4,3,6,7,8]) or array_position(selected_needs,null::integer) is not null then raise exception 'INVALID_CHECKIN';end if;
 if selected_relationship is null or cardinality(selected_relationship)>8 or coalesce(array_ndims(selected_relationship),1)<>1 or not (selected_relationship <@ array[0,1,2,3,4,5,6,7]) or array_position(selected_relationship,null::integer) is not null then raise exception 'INVALID_CHECKIN';end if;
 insert into between_us_private.emotional_checkins(pair_id,author_id,day,mood,needs,updated_at,relationship)
 values(expected_pair,u,d,selected_mood,array(select distinct n from unnest(selected_needs) n order by n),now(),array(select distinct n from unnest(selected_relationship) n order by n))
 on conflict(pair_id,author_id) do update set day=excluded.day,mood=excluded.mood,needs=excluded.needs,updated_at=excluded.updated_at,relationship=excluded.relationship;
end;$function$;
CREATE OR REPLACE FUNCTION between_us_private.emotional_status(expected_pair uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date:=between_us_private.pair_day(expected_pair); result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
 select jsonb_build_object('day',d,'mine_stored',a.author_id is not null,
 'mine',case when a.day=d then jsonb_build_object('mood',a.mood,'needs',a.needs,'updated_at',a.updated_at) else null end,
 'partner',case when b.day=d then jsonb_build_object('mood',b.mood,'needs',b.needs,'updated_at',b.updated_at) else null end)
 into result from between_us_private.pairs p
 left join between_us_private.emotional_checkins a on a.pair_id=p.id and a.author_id=u
 left join between_us_private.emotional_checkins b on b.pair_id=p.id and b.author_id=case when p.user_a=u then p.user_b else p.user_a end
 where p.id=expected_pair and u in(p.user_a,p.user_b);
 if result is null then raise exception 'PAIR_UNAVAILABLE';end if;
 return result;
end;$function$;
CREATE OR REPLACE FUNCTION between_us_private.emotional_status_v3(expected_pair uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); d date:=between_us_private.pair_day(expected_pair); result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
 select jsonb_build_object('day',d,'mine_stored',a.author_id is not null,
 'mine',case when a.day=d then jsonb_build_object('mood',a.mood,'needs',a.needs,'relationship',a.relationship,'updated_at',a.updated_at) else null end,
 'partner',case when b.day=d then jsonb_build_object('mood',b.mood,'needs',b.needs,'relationship',b.relationship,'updated_at',b.updated_at) else null end)
 into result from between_us_private.pairs p
 left join between_us_private.emotional_checkins a on a.pair_id=p.id and a.author_id=u
 left join between_us_private.emotional_checkins b on b.pair_id=p.id and b.author_id=case when p.user_a=u then p.user_b else p.user_a end
 where p.id=expected_pair and u in(p.user_a,p.user_b);
 if result is null then raise exception 'PAIR_UNAVAILABLE';end if;
 return result;
end;$function$;
commit;
