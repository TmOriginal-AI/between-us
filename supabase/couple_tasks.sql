begin;
create table between_us_private.couple_tasks (
 id uuid primary key default gen_random_uuid(),
 pair_id uuid not null references between_us_private.pairs(id) on delete cascade,
 proposer_id uuid not null references auth.users(id) on delete cascade,
 template_id integer check(template_id between 0 and 5),
 title text,
 due_on date,
 status text not null default 'pending' check(status in ('pending','active','completed','declined','cancelled')),
 created_at timestamptz not null default now(),
 accepted_at timestamptz,
 completed_at timestamptz,
 updated_at timestamptz not null default now(),
 check ((template_id is not null and title is null) or (template_id is null and title is not null and char_length(btrim(title)) between 1 and 200))
);
create index couple_tasks_pair_updated_idx on between_us_private.couple_tasks(pair_id,updated_at desc);
alter table between_us_private.couple_tasks enable row level security;
revoke all on between_us_private.couple_tasks from public,anon,authenticated;
create function between_us_private.tasks_list(expected_pair uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'mine',c.proposer_id=u,'template_id',c.template_id,'title',c.title,'due_on',c.due_on,'status',c.status,'created_at',c.created_at,'accepted_at',c.accepted_at,'completed_at',c.completed_at,'updated_at',c.updated_at) order by c.updated_at desc,c.id),'[]'::jsonb) into result
 from between_us_private.couple_tasks c where c.pair_id=expected_pair;
 return result;
end;$$;
create function between_us_private.tasks_propose(expected_pair uuid,chosen_template integer,custom_title text,target_date date) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if chosen_template is not null then
  if chosen_template not between 0 and 5 or custom_title is not null then raise exception 'INVALID_TASK';end if;
 elsif custom_title is null or char_length(btrim(custom_title)) not between 1 and 200 then raise exception 'INVALID_TASK';end if;
 if target_date is not null and (not isfinite(target_date) or target_date < (now() at time zone 'UTC')::date-1 or target_date > (now() at time zone 'UTC')::date+3650) then raise exception 'INVALID_TASK_DATE';end if;
 if (select count(*) from between_us_private.couple_tasks c where c.pair_id=expected_pair)>=300 or (select count(*) from between_us_private.couple_tasks c where c.pair_id=expected_pair and c.status in ('pending','active'))>=50 or (select count(*) from between_us_private.couple_tasks c where c.pair_id=expected_pair and c.proposer_id=u and c.created_at>now()-interval '1 hour')>=20 then raise exception 'TASK_LIMIT';end if;
 insert into between_us_private.couple_tasks(pair_id,proposer_id,template_id,title,due_on) values(expected_pair,u,chosen_template,case when custom_title is null then null else btrim(custom_title) end,target_date);
end;$$;
create function between_us_private.tasks_transition(expected_pair uuid,task_id uuid,expected_status text,action text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r between_us_private.couple_tasks%rowtype; next_status text;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 select * into r from between_us_private.couple_tasks c where c.pair_id=expected_pair and c.id=task_id;
 if not found or r.status is distinct from expected_status then raise exception 'TASK_CHANGED';end if;
 if r.status='pending' and r.proposer_id<>u and action='accept' then next_status:='active';
 elsif r.status='pending' and r.proposer_id<>u and action='decline' then next_status:='declined';
 elsif r.status='pending' and r.proposer_id=u and action='cancel' then next_status:='cancelled';
 elsif r.status='active' and action='complete' then next_status:='completed';
 elsif r.status='active' and action='cancel' then next_status:='cancelled';
 elsif r.status='completed' and action='reopen' then next_status:='active';
 elsif r.status in ('completed','declined','cancelled') and action='delete' then
  delete from between_us_private.couple_tasks c where c.id=r.id;return;
 else raise exception 'INVALID_TASK_ACTION';end if;
 if next_status='active' and r.status='completed' and (select count(*) from between_us_private.couple_tasks c where c.pair_id=expected_pair and c.status in ('pending','active'))>=50 then raise exception 'TASK_LIMIT';end if;
 update between_us_private.couple_tasks c set status=next_status,updated_at=now(),accepted_at=case when r.status='pending' and next_status='active' then now() else c.accepted_at end,completed_at=case when next_status='completed' then now() when action='reopen' then null else c.completed_at end where c.id=r.id;
end;$$;
revoke all on function between_us_private.tasks_list(uuid) from public,anon,authenticated;
grant execute on function between_us_private.tasks_list(uuid) to authenticated;
create function public.between_us_tasks_list(expected_pair uuid) returns jsonb language plpgsql security invoker set search_path='' as $$ begin return between_us_private.tasks_list(expected_pair);  end;$$;
revoke all on function public.between_us_tasks_list(uuid) from public,anon,authenticated;
grant execute on function public.between_us_tasks_list(uuid) to authenticated;
revoke all on function between_us_private.tasks_propose(uuid,integer,text,date) from public,anon,authenticated;
grant execute on function between_us_private.tasks_propose(uuid,integer,text,date) to authenticated;
create function public.between_us_tasks_propose(expected_pair uuid,chosen_template integer,custom_title text,target_date date) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.tasks_propose(expected_pair,chosen_template,custom_title,target_date); return; end;$$;
revoke all on function public.between_us_tasks_propose(uuid,integer,text,date) from public,anon,authenticated;
grant execute on function public.between_us_tasks_propose(uuid,integer,text,date) to authenticated;
revoke all on function between_us_private.tasks_transition(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function between_us_private.tasks_transition(uuid,uuid,text,text) to authenticated;
create function public.between_us_tasks_transition(expected_pair uuid,task_id uuid,expected_status text,action text) returns void language plpgsql security invoker set search_path='' as $$ begin perform between_us_private.tasks_transition(expected_pair,task_id,expected_status,action); return; end;$$;
revoke all on function public.between_us_tasks_transition(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.between_us_tasks_transition(uuid,uuid,text,text) to authenticated;
commit;