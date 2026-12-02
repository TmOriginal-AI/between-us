-- BETWEEN US v0.4: pairing foundation. Apply to a dedicated Supabase project.
-- No personal journals, check-ins or historical local data are uploaded by this migration.
begin;
create schema if not exists between_us_private;
revoke all on schema between_us_private from public, anon, authenticated;
create table between_us_private.pairs (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null unique references auth.users(id) on delete cascade,
  user_b uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (user_a <> user_b)
);
create table between_us_private.invites (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table between_us_private.pairs enable row level security;
alter table between_us_private.invites enable row level security;
revoke all on all tables in schema between_us_private from public, anon, authenticated;

-- All pairing mutations take the same transaction lock to enforce one pair per user
-- even when users accept simultaneous invitations. Revisit this at scale.
create function public.between_us_pair_status() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare u uuid := auth.uid(); result jsonb;
begin
  if u is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  select jsonb_build_object('paired',true,'pair_id',p.id,'created_at',p.created_at)
    into result from between_us_private.pairs p where p.user_a=u or p.user_b=u;
  return coalesce(result,jsonb_build_object('paired',false));
end;
$$;

create function public.between_us_create_invite() returns text
language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); token text;
begin
  if u is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  perform pg_catalog.pg_advisory_xact_lock(427190240);
  if exists(select 1 from between_us_private.pairs p where p.user_a=u or p.user_b=u) then
    raise exception 'ALREADY_PAIRED';
  end if;
  -- Two independent random UUIDs: approximately 244 bits of randomness.
  token := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  insert into between_us_private.invites(owner_id,token_hash,expires_at)
    values(u,pg_catalog.sha256(pg_catalog.convert_to(token,'UTF8')),now()+interval '24 hours')
    on conflict(owner_id) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at,created_at=now();
  return token;
end;
$$;

create function public.between_us_accept_invite(invitation text) returns uuid
language plpgsql security definer set search_path = ''
as $$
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
  insert into between_us_private.pairs(user_a,user_b) values(inviter,u) returning id into pair_id;
  delete from between_us_private.invites i where i.owner_id in(u,inviter);
  return pair_id;
end;
$$;

create function public.between_us_revoke_invite() returns void
language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  perform pg_catalog.pg_advisory_xact_lock(427190240);
  delete from between_us_private.invites where owner_id=u;
end;
$$;

create function public.between_us_disconnect() returns void
language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  perform pg_catalog.pg_advisory_xact_lock(427190240);
  delete from between_us_private.pairs p where p.user_a=u or p.user_b=u;
  delete from between_us_private.invites where owner_id=u;
end;
$$;

revoke all on function public.between_us_pair_status() from public, anon, authenticated;
revoke all on function public.between_us_create_invite() from public, anon, authenticated;
revoke all on function public.between_us_accept_invite(text) from public, anon, authenticated;
revoke all on function public.between_us_revoke_invite() from public, anon, authenticated;
revoke all on function public.between_us_disconnect() from public, anon, authenticated;
grant execute on function public.between_us_pair_status() to authenticated;
grant execute on function public.between_us_create_invite() to authenticated;
grant execute on function public.between_us_accept_invite(text) to authenticated;
grant execute on function public.between_us_revoke_invite() to authenticated;
grant execute on function public.between_us_disconnect() to authenticated;
commit;
