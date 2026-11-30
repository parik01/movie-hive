begin;
create table if not exists public.personal_collection_access (
  owner_id uuid not null references auth.users(id) on delete cascade,
  collection_id uuid not null,
  mode text not null default 'private' check (mode in ('private','selected','friends')),
  allowed_accounts uuid[] not null default '{}' check (cardinality(allowed_accounts)<=100),
  primary key(owner_id,collection_id),
  check (mode='selected' or cardinality(allowed_accounts)=0)
);
alter table public.personal_collection_access enable row level security;
revoke all on public.personal_collection_access from public, anon, authenticated;
grant select,insert,update,delete on public.personal_collection_access to authenticated;
create policy "Owner manages collection access" on public.personal_collection_access
for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

-- Return only explicitly shared collections, never the owner's full library or ACL.
create or replace function public.read_movie_hive_friend_collections(friend_code text)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'id', a.collection_id, 'name', left(c.value->>'name',60),
   'description',left(c.value->>'description',280),
   'films', case when jsonb_typeof(c.value->'films')='array' then c.value->'films' else '[]'::jsonb end
 ) order by c.value->>'name'), '[]'::jsonb)
 from public.friend_codes fc
 join public.personal_collection_access a on a.owner_id=fc.account_id
 join public.account_libraries l on l.account_id=a.owner_id
 cross join lateral jsonb_array_elements(case when jsonb_typeof(l.content->'collections')='array'
   then l.content->'collections' else '[]'::jsonb end) c
 where auth.uid() is not null and fc.code=friend_code
 and public.is_movie_hive_friend(a.owner_id)
 and (a.mode='friends' or (a.mode='selected' and auth.uid()=any(a.allowed_accounts)))
 and c.value->>'id'=a.collection_id::text
 and not coalesce(l.content->'deletedCollections' ? a.collection_id::text,false)
 and jsonb_typeof(c.value->'name')='string';
$$;
revoke all on function public.read_movie_hive_friend_collections(text) from public,anon,authenticated;
grant execute on function public.read_movie_hive_friend_collections(text) to authenticated;
commit;
