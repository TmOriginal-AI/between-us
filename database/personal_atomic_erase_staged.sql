-- Applied migration personal_atomic_erase_staged, checkpoint 169.
create function between_us_private.erase_personal_generation(expected_generation bigint, confirmed boolean)
returns table(generation bigint, erased_count bigint)
language plpgsql security definer set search_path='' as $$
declare owner_id uuid; current_generation bigint; next_generation bigint; affected bigint;
begin
 owner_id:=auth.uid();
 if owner_id is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or confirmed is distinct from true then
  raise exception 'PERSONAL_ERASE_NOT_AUTHORIZED' using errcode='42501';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text,166));
 select g.generation into current_generation from public.between_us_personal_generations g where g.user_id=owner_id;
 current_generation:=coalesce(current_generation,1);
 if expected_generation is distinct from current_generation or current_generation>=9007199254740991 then
  raise exception 'PERSONAL_STALE_GENERATION' using errcode='40001';
 end if;
 next_generation:=current_generation+1;
 insert into public.between_us_personal_generations(user_id,generation) values(owner_id,next_generation)
 on conflict(user_id) do update set generation=excluded.generation;
 update public.between_us_personal_records r set payload=null,revision=r.revision+1,generation=next_generation
 where r.user_id=owner_id and r.payload is not null;
 get diagnostics affected=row_count;
 return query select next_generation,affected;
end; $$;
revoke all on function between_us_private.erase_personal_generation(bigint,boolean) from public,anon,authenticated;
