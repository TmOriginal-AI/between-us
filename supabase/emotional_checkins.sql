begin;
create table between_us_private.emotional_checkins (
 pair_id uuid not null references between_us_private.pairs(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 mood integer not null check (mood between 0 and 4),
 needs integer[] not null default '{}' check (cardinality(needs)<=6 and needs <@ array[0,1,2,3,4,5] and array_position(needs,null::integer) is null),
 updated_at timestamptz not null default now(),
 primary key(pair_id,author_id)
);
alter table between_us_private.emotional_checkins enable row level security;
revoke all on between_us_private.emotional_checkins from public,anon,authenticated;
create function between_us_private.emotional_status(expected_pair uuid) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date; result jsonb;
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
end;$$;
create function between_us_private.emotional_share(expected_pair uuid,expected_day date,selected_mood integer,selected_needs integer[]) returns void
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if expected_day is distinct from d then raise exception 'DAY_CHANGED';end if;
 if selected_mood is null or selected_mood not between 0 and 4 or selected_needs is null or cardinality(selected_needs)>6 or coalesce(array_ndims(selected_needs),1)<>1 or not (selected_needs <@ array[0,1,2,3,4,5]) or array_position(selected_needs,null::integer) is not null then raise exception 'INVALID_CHECKIN';end if;
 insert into between_us_private.emotional_checkins(pair_id,author_id,day,mood,needs,updated_at)
 values(expected_pair,u,d,selected_mood,array(select distinct n from unnest(selected_needs) n order by n),now())
 on conflict(pair_id,author_id) do update set day=excluded.day,mood=excluded.mood,needs=excluded.needs,updated_at=excluded.updated_at;
end;$$;
create function between_us_private.emotional_withdraw(expected_pair uuid) returns void
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 delete from between_us_private.emotional_checkins c where c.pair_id=expected_pair and c.author_id=u;
end;$$;
revoke all on function between_us_private.emotional_status(uuid) from public,anon,authenticated;
grant execute on function between_us_private.emotional_status(uuid) to authenticated;
create function public.between_us_emotional_status(expected_pair uuid) returns jsonb language plpgsql security invoker set search_path='' as $$ begin return between_us_private.emotional_status(expected_pair);  end;$$;
revoke all on function public.between_us_emotional_status(uuid) from public,anon,authenticated;
grant execute on function public.between_us_emotional_status(uuid) to authenticated;
revoke all on function between_us_private.emotional_share(uuid,date,integer,integer[]) from public,anon,authenticated;
grant execute on function between_us_private.emotional_share(uuid,date,integer,integer[]) to authenticated;
create function public.between_us_emotional_share(expected_pair uuid,expected_day date,selected_mood integer,selected_needs integer[]) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.emotional_share(expected_pair,expected_day,selected_mood,selected_needs); return; end;$$;
revoke all on function public.between_us_emotional_share(uuid,date,integer,integer[]) from public,anon,authenticated;
grant execute on function public.between_us_emotional_share(uuid,date,integer,integer[]) to authenticated;
revoke all on function between_us_private.emotional_withdraw(uuid) from public,anon,authenticated;
grant execute on function between_us_private.emotional_withdraw(uuid) to authenticated;
create function public.between_us_emotional_withdraw(expected_pair uuid) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.emotional_withdraw(expected_pair); return; end;$$;
revoke all on function public.between_us_emotional_withdraw(uuid) from public,anon,authenticated;
grant execute on function public.between_us_emotional_withdraw(uuid) to authenticated;
commit;