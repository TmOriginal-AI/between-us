-- Applied migration personal_generation_guard, checkpoint 166.
create table public.between_us_personal_generations (
 user_id uuid primary key references auth.users(id) on delete cascade,
 generation bigint not null default 1 check(generation between 1 and 9007199254740991)
);
alter table public.between_us_personal_generations enable row level security;
alter table public.between_us_personal_generations force row level security;
revoke all on public.between_us_personal_generations from public,anon,authenticated;
grant select on public.between_us_personal_generations to authenticated;
create policy personal_generation_read on public.between_us_personal_generations for select to authenticated using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
alter table public.between_us_personal_records add column generation bigint check(generation between 1 and 9007199254740991);
create function public.between_us_personal_generation_guard() returns trigger language plpgsql security invoker set search_path='' as $$
declare current_generation bigint;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 166));
 select generation into current_generation from public.between_us_personal_generations where user_id=new.user_id;
 if new.generation is null or new.generation is distinct from coalesce(current_generation,1) then
  raise exception 'PERSONAL_STALE_GENERATION' using errcode='40001';
 end if;
 return new;
end; $$;
revoke all on function public.between_us_personal_generation_guard() from public,anon,authenticated;
create trigger personal_generation_guard before insert or update on public.between_us_personal_records for each row execute function public.between_us_personal_generation_guard();
