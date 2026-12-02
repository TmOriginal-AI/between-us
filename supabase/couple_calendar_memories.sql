begin;
create table between_us_private.couple_entries (
 id uuid primary key default gen_random_uuid(),
 pair_id uuid not null references between_us_private.pairs(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('event','memory')),
 title text not null check(char_length(btrim(title)) between 1 and 120),
 body text not null default '' check(char_length(body)<=2000),
 entry_date date not null check(entry_date between date '1900-01-01' and date '2200-12-31'),
 event_type integer,
 repeat_rule text not null default 'none' check(repeat_rule in ('none','weekly','monthly','yearly')),
 created_at timestamptz not null default now(),
 check((kind='event' and event_type is not null and event_type between 0 and 3) or (kind='memory' and event_type is null and repeat_rule='none'))
);
create index couple_entries_pair_date_idx on between_us_private.couple_entries(pair_id,entry_date desc);
alter table between_us_private.couple_entries enable row level security;
revoke all on between_us_private.couple_entries from public,anon,authenticated;
create function between_us_private.entries_list(expected_pair uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'mine',c.author_id=u,'kind',c.kind,'title',c.title,'body',c.body,'entry_date',c.entry_date,'event_type',c.event_type,'repeat_rule',c.repeat_rule,'created_at',c.created_at) order by c.entry_date desc,c.created_at desc,c.id),'[]'::jsonb) into result from between_us_private.couple_entries c where c.pair_id=expected_pair;
 return result;
end;$$;
create function between_us_private.entries_add(expected_pair uuid,entry_kind text,entry_title text,entry_body text,chosen_date date,chosen_type integer,chosen_repeat text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if entry_kind is null or entry_kind not in ('event','memory') or entry_title is null or char_length(btrim(entry_title)) not between 1 and 120 or entry_body is null or char_length(entry_body)>2000 or chosen_date is null or not isfinite(chosen_date) or chosen_date not between date '1900-01-01' and date '2200-12-31' or chosen_repeat is null or chosen_repeat not in ('none','weekly','monthly','yearly') then raise exception 'INVALID_ENTRY';end if;
 if (entry_kind='event' and (chosen_type is null or chosen_type not between 0 and 3)) or (entry_kind='memory' and (chosen_type is not null or chosen_repeat<>'none' or chosen_date>(now() at time zone 'UTC')::date+1)) then raise exception 'INVALID_ENTRY';end if;
 if (select count(*) from between_us_private.couple_entries c where c.pair_id=expected_pair and c.kind=entry_kind)>=500 or (select count(*) from between_us_private.couple_entries c where c.pair_id=expected_pair and c.author_id=u and c.created_at>now()-interval '1 hour')>=30 then raise exception 'ENTRY_LIMIT';end if;
 insert into between_us_private.couple_entries(pair_id,author_id,kind,title,body,entry_date,event_type,repeat_rule) values(expected_pair,u,entry_kind,btrim(entry_title),entry_body,chosen_date,chosen_type,chosen_repeat);
end;$$;
create function between_us_private.entries_delete(expected_pair uuid,entry_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 delete from between_us_private.couple_entries c where c.pair_id=expected_pair and c.id=entry_id and c.author_id=u;
 if not found then raise exception 'ENTRY_UNAVAILABLE';end if;
end;$$;
revoke all on function between_us_private.entries_list(uuid) from public,anon,authenticated;
grant execute on function between_us_private.entries_list(uuid) to authenticated;
create function public.between_us_entries_list(expected_pair uuid) returns jsonb language plpgsql security invoker set search_path='' as $$ begin return between_us_private.entries_list(expected_pair);  end;$$;
revoke all on function public.between_us_entries_list(uuid) from public,anon,authenticated;
grant execute on function public.between_us_entries_list(uuid) to authenticated;
revoke all on function between_us_private.entries_add(uuid,text,text,text,date,integer,text) from public,anon,authenticated;
grant execute on function between_us_private.entries_add(uuid,text,text,text,date,integer,text) to authenticated;
create function public.between_us_entries_add(expected_pair uuid,entry_kind text,entry_title text,entry_body text,chosen_date date,chosen_type integer,chosen_repeat text) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.entries_add(expected_pair,entry_kind,entry_title,entry_body,chosen_date,chosen_type,chosen_repeat); return; end;$$;
revoke all on function public.between_us_entries_add(uuid,text,text,text,date,integer,text) from public,anon,authenticated;
grant execute on function public.between_us_entries_add(uuid,text,text,text,date,integer,text) to authenticated;
revoke all on function between_us_private.entries_delete(uuid,uuid) from public,anon,authenticated;
grant execute on function between_us_private.entries_delete(uuid,uuid) to authenticated;
create function public.between_us_entries_delete(expected_pair uuid,entry_id uuid) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.entries_delete(expected_pair,entry_id); return; end;$$;
revoke all on function public.between_us_entries_delete(uuid,uuid) from public,anon,authenticated;
grant execute on function public.between_us_entries_delete(uuid,uuid) to authenticated;
commit;