-- Applied migration personal_erase_wrapper_staged, checkpoint 171.
create function public.between_us_erase_personal_generation(expected_generation bigint, confirmed boolean)
returns table(generation bigint, erased_count bigint)
language sql security invoker set search_path='' as $$
 select e.generation,e.erased_count from between_us_private.erase_personal_generation(expected_generation,confirmed) e;
$$;
revoke all on function public.between_us_erase_personal_generation(bigint,boolean) from public,anon,authenticated;
