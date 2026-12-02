begin;
alter table between_us_private.emotional_checkins
 drop constraint emotional_checkins_mood_check,
 drop constraint emotional_checkins_needs_check,
 add constraint emotional_checkins_mood_check check (mood between 0 and 6),
 add constraint emotional_checkins_needs_check check (cardinality(needs)<=8 and needs <@ array[0,1,2,3,4,5,6,7,8,9] and array_position(needs,null::integer) is null);
create function between_us_private.emotional_share_v2(expected_pair uuid,expected_day date,selected_mood integer,selected_needs integer[]) returns void
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 if selected_mood is null or selected_mood not in (3,5,2,1,6) or selected_needs is null or cardinality(selected_needs)>8 or coalesce(array_ndims(selected_needs),1)<>1 or not (selected_needs <@ array[2,0,9,4,3,6,7,8]) or array_position(selected_needs,null::integer) is not null then raise exception 'INVALID_CHECKIN';end if;
 insert into between_us_private.emotional_checkins(pair_id,author_id,day,mood,needs,updated_at)
 values(expected_pair,u,d,selected_mood,array(select distinct n from unnest(selected_needs) n order by n),now())
 on conflict(pair_id,author_id) do update set day=excluded.day,mood=excluded.mood,needs=excluded.needs,updated_at=excluded.updated_at;
end;$$;

revoke all on function between_us_private.emotional_share_v2(uuid,date,integer,integer[]) from public,anon,authenticated;
grant execute on function between_us_private.emotional_share_v2(uuid,date,integer,integer[]) to authenticated;
create function public.between_us_emotional_share_v2(expected_pair uuid,expected_day date,selected_mood integer,selected_needs integer[]) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.emotional_share_v2(expected_pair,expected_day,selected_mood,selected_needs); return; end;$$;
revoke all on function public.between_us_emotional_share_v2(uuid,date,integer,integer[]) from public,anon,authenticated;
grant execute on function public.between_us_emotional_share_v2(uuid,date,integer,integer[]) to authenticated;
create function public.between_us_emotional_status_v2(expected_pair uuid) returns jsonb language plpgsql security invoker set search_path='' as $$ begin return between_us_private.emotional_status(expected_pair); end;$$;
revoke all on function public.between_us_emotional_status_v2(uuid) from public,anon,authenticated;
grant execute on function public.between_us_emotional_status_v2(uuid) to authenticated;
-- Older cached clients cannot display the new IDs; omit unsupported shares rather than relabeling them.
create or replace function public.between_us_emotional_status(expected_pair uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb; k text; v jsonb;
begin
 r:=between_us_private.emotional_status(expected_pair);
 foreach k in array array['mine','partner'] loop
  v:=r->k;
  if v is not null and v<>'null'::jsonb and ((v->>'mood')::integer>4 or exists(select 1 from jsonb_array_elements_text(v->'needs') n where n::integer>5)) then r:=jsonb_set(r,array[k],'null'::jsonb);end if;
 end loop;
 return r;
end;$$;
commit;