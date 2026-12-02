begin;
alter table between_us_private.couple_tasks drop constraint couple_tasks_template_id_check, add constraint couple_tasks_template_id_check check(template_id between 0 and 47);
create or replace function between_us_private.tasks_propose(expected_pair uuid,chosen_template integer,custom_title text,target_date date) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'AUTH_REQUIRED' using errcode='28000';end if;
 perform pg_catalog.pg_advisory_xact_lock(427190240);
 if not exists(select 1 from between_us_private.pairs p where p.id=expected_pair and u in(p.user_a,p.user_b)) then raise exception 'PAIR_UNAVAILABLE';end if;
 if chosen_template is not null then
  if chosen_template not between 0 and 47 or custom_title is not null then raise exception 'INVALID_TASK';end if;
 elsif custom_title is null or char_length(btrim(custom_title)) not between 1 and 200 then raise exception 'INVALID_TASK';end if;
 if target_date is not null and (not isfinite(target_date) or target_date < (now() at time zone 'UTC')::date-1 or target_date > (now() at time zone 'UTC')::date+3650) then raise exception 'INVALID_TASK_DATE';end if;
 if (select count(*) from between_us_private.couple_tasks c where c.pair_id=expected_pair)>=300 or (select count(*) from between_us_private.couple_tasks c where c.pair_id=expected_pair and c.status in ('pending','active'))>=50 or (select count(*) from between_us_private.couple_tasks c where c.pair_id=expected_pair and c.proposer_id=u and c.created_at>now()-interval '1 hour')>=20 then raise exception 'TASK_LIMIT';end if;
 insert into between_us_private.couple_tasks(pair_id,proposer_id,template_id,title,due_on) values(expected_pair,u,chosen_template,case when custom_title is null then null else btrim(custom_title) end,target_date);
end;$$;

commit;