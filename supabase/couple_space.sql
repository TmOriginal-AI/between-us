begin;
create table between_us_private.shared_notes (
 id uuid primary key default gen_random_uuid(),
 pair_id uuid not null references between_us_private.pairs(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 500),
 created_at timestamptz not null default now()
);
create index shared_notes_pair_time on between_us_private.shared_notes(pair_id,created_at desc);
alter table between_us_private.shared_notes enable row level security;
revoke all on between_us_private.shared_notes from public,anon,authenticated;
create or replace function between_us_private.between_us_pair_status() returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); r jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
 select jsonb_build_object('paired',true,'pair_id',p.id,'created_at',p.created_at,
 'my_name',left(btrim(coalesce(me.raw_user_meta_data->>'display_name','')),40),
 'partner_name',left(btrim(coalesce(other.raw_user_meta_data->>'display_name','')),40))
 into r from between_us_private.pairs p
 join auth.users me on me.id=u
 join auth.users other on other.id=case when p.user_a=u then p.user_b else p.user_a end
 where p.user_a=u or p.user_b=u;
 return coalesce(r,jsonb_build_object('paired',false));
end;$$;
create function between_us_private.shared_list(expected_pair uuid) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'body',s.body,'mine',s.author_id=u,'created_at',s.created_at) order by s.created_at desc),'[]'::jsonb)
 into result from (select n.* from between_us_private.shared_notes n where n.pair_id=expected_pair order by n.created_at desc limit 100) s;
 return result;
end;$$;
create function between_us_private.shared_add(expected_pair uuid,note_body text) returns void
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if note_body is null or char_length(btrim(note_body)) not between 1 and 500 then raise exception 'INVALID_NOTE';end if;
 if (select count(*) from between_us_private.shared_notes n where n.author_id=u and n.created_at>now()-interval '1 hour')>=30 then raise exception 'RATE_LIMIT';end if;
 if (select count(*) from between_us_private.shared_notes n where n.pair_id=expected_pair)>=1000 then raise exception 'NOTE_LIMIT';end if;
 insert into between_us_private.shared_notes(pair_id,author_id,body) values(expected_pair,u,btrim(note_body));
end;$$;
create function between_us_private.shared_delete(expected_pair uuid,note_id uuid) returns void
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 delete from between_us_private.shared_notes n where n.pair_id=expected_pair and n.id=note_id and n.author_id=u;
end;$$;
revoke all on function between_us_private.shared_list(uuid) from public,anon,authenticated;
grant execute on function between_us_private.shared_list(uuid) to authenticated;
create function public.between_us_shared_list(expected_pair uuid) returns jsonb language plpgsql security invoker set search_path='' as $$ begin return between_us_private.shared_list(expected_pair);  end;$$;
revoke all on function public.between_us_shared_list(uuid) from public,anon,authenticated;
grant execute on function public.between_us_shared_list(uuid) to authenticated;
revoke all on function between_us_private.shared_add(uuid,text) from public,anon,authenticated;
grant execute on function between_us_private.shared_add(uuid,text) to authenticated;
create function public.between_us_shared_add(expected_pair uuid,note_body text) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.shared_add(expected_pair,note_body); return; end;$$;
revoke all on function public.between_us_shared_add(uuid,text) from public,anon,authenticated;
grant execute on function public.between_us_shared_add(uuid,text) to authenticated;
revoke all on function between_us_private.shared_delete(uuid,uuid) from public,anon,authenticated;
grant execute on function between_us_private.shared_delete(uuid,uuid) to authenticated;
create function public.between_us_shared_delete(expected_pair uuid,note_id uuid) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.shared_delete(expected_pair,note_id); return; end;$$;
revoke all on function public.between_us_shared_delete(uuid,uuid) from public,anon,authenticated;
grant execute on function public.between_us_shared_delete(uuid,uuid) to authenticated;
commit;