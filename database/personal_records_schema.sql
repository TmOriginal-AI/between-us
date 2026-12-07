-- Applied to Supabase project before QA checkpoint 145. No data migration.
create table public.between_us_personal_records (
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('journal','commitments','sessions','checkins','tasks','preferences')),
 record_id text not null check (char_length(record_id) between 1 and 160),
 payload jsonb,
 revision bigint not null default 1 check (revision > 0),
 updated_at timestamptz not null default now(),
 primary key(user_id,kind,record_id),
 check (payload is null or (jsonb_typeof(payload)='object' and octet_length(payload::text)<=65536))
);
alter table public.between_us_personal_records enable row level security;
alter table public.between_us_personal_records force row level security;
revoke all on public.between_us_personal_records from public, anon, authenticated;
grant select, insert, update on public.between_us_personal_records to authenticated;
create policy personal_read on public.between_us_personal_records for select to authenticated using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
create policy personal_insert on public.between_us_personal_records for insert to authenticated with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false) and revision=1);
create policy personal_update on public.between_us_personal_records for update to authenticated using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false)) with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
create function public.between_us_personal_revision_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.user_id<>old.user_id or new.kind<>old.kind or new.record_id<>old.record_id or new.revision<>old.revision+1 then raise exception 'PERSONAL_REVISION_CONFLICT' using errcode='40001'; end if;
 if old.payload is null and new.payload is not null then raise exception 'PERSONAL_RECORD_DELETED' using errcode='22023'; end if;
 new.updated_at=now(); return new;
end; $$;
revoke all on function public.between_us_personal_revision_guard() from public, anon, authenticated;
create trigger personal_revision_guard before update on public.between_us_personal_records for each row execute function public.between_us_personal_revision_guard();
