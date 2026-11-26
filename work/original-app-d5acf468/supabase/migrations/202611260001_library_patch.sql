begin;

-- Optional transport optimization. Existing clients can continue replacing content.
-- SECURITY INVOKER preserves the existing row-level security policies.
create or replace function public.patch_movie_hive_library(
  expected_revision bigint,
  film_patch jsonb,
  removed_films text[],
  field_patch jsonb,
  removed_fields text[]
) returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_revision bigint;
  allowed_fields constant text[] := array[
    'collections', 'firstTicketOpened', 'earnedTickets', 'ticketDates',
    'featuredTicket', 'togetherResults', 'deletedCollections'
  ];
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if jsonb_typeof(film_patch) is distinct from 'object'
    or jsonb_typeof(field_patch) is distinct from 'object'
    or removed_films is null or removed_fields is null
    or exists (select 1 from jsonb_object_keys(field_patch) as f(key) where not (f.key = any(allowed_fields)))
    or not (removed_fields <@ allowed_fields)
  then
    raise exception 'Invalid library patch' using errcode = '22023';
  end if;
  update public.account_libraries as a
  set content = jsonb_set(
    (a.content - removed_fields) || field_patch,
    '{films}',
    (coalesce(a.content -> 'films', '{}'::jsonb) - removed_films) || film_patch,
    true
  ),
  revision = a.revision + 1
  where a.account_id = (select auth.uid()) and a.revision = expected_revision
  returning a.revision into new_revision;
  return new_revision;
end;
$$;
revoke all on function public.patch_movie_hive_library(bigint, jsonb, text[], jsonb, text[]) from public, anon;
grant execute on function public.patch_movie_hive_library(bigint, jsonb, text[], jsonb, text[]) to authenticated;

commit;
