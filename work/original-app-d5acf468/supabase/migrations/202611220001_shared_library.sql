begin;

create table public.shared_collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60)
);
create table public.shared_collection_members (
  collection_id uuid not null references public.shared_collections(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Участник' check (char_length(label) between 1 and 60),
  accepted boolean not null default false,
  primary key (collection_id, account_id)
);
create index shared_collection_members_account on public.shared_collection_members (account_id, collection_id);
create table public.shared_collection_films (
  collection_id uuid not null references public.shared_collections(id) on delete cascade,
  film_id bigint not null,
  primary key (collection_id, film_id)
);
create table public.profile_showcases (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  ticket text check (char_length(ticket) <= 80),
  favorites bigint[] not null check (cardinality(favorites) <= 5)
);

alter table public.shared_collections enable row level security;
alter table public.shared_collection_members enable row level security;
alter table public.shared_collection_films enable row level security;
alter table public.profile_showcases enable row level security;
revoke all on public.shared_collections, public.shared_collection_members, public.shared_collection_films, public.profile_showcases from public, anon, authenticated;
grant select, delete on public.shared_collections to authenticated;
grant insert (title) on public.shared_collections to authenticated;
alter table public.shared_collections alter column owner_id set default auth.uid();
grant select, delete on public.shared_collection_members to authenticated;
grant insert (collection_id, account_id, label), update (accepted) on public.shared_collection_members to authenticated;
grant select, insert, delete on public.shared_collection_films to authenticated;
grant select, insert, update, delete on public.profile_showcases to authenticated;

create function public.can_edit_shared_collection(collection uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.shared_collections where id = collection and owner_id = auth.uid())
    or exists(select 1 from public.shared_collection_members where collection_id = collection and account_id = auth.uid() and accepted);
$$;
revoke all on function public.can_edit_shared_collection(uuid) from public, anon;
grant execute on function public.can_edit_shared_collection(uuid) to authenticated;

create policy "Read joined or invited collection" on public.shared_collections for select to authenticated using (
  owner_id = (select auth.uid()) or exists (
    select 1 from public.shared_collection_members where collection_id = shared_collections.id and account_id = (select auth.uid())
  )
);
create policy "Create owned collection" on public.shared_collections for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Delete owned collection" on public.shared_collections for delete to authenticated using (owner_id = (select auth.uid()));
create policy "Read own membership or memberships in owned collections" on public.shared_collection_members for select to authenticated
  using (account_id = (select auth.uid()) or public.can_edit_shared_collection(collection_id));
create policy "Invite member as collection owner" on public.shared_collection_members for insert to authenticated with check (
  account_id <> (select auth.uid()) and not accepted and exists (
    select 1 from public.shared_collections where id = shared_collection_members.collection_id and owner_id = (select auth.uid())
  )
);
create policy "Accept own invitation" on public.shared_collection_members for update to authenticated
  using (account_id = (select auth.uid()) and not accepted)
  with check (account_id = (select auth.uid()) and accepted);
create policy "Leave or remove member" on public.shared_collection_members for delete to authenticated using (
  account_id = (select auth.uid()) or exists (
    select 1 from public.shared_collections where id = shared_collection_members.collection_id and owner_id = (select auth.uid())
  )
);
create policy "Read shared films as member" on public.shared_collection_films for select to authenticated using (public.can_edit_shared_collection(collection_id));
create policy "Add shared films as member" on public.shared_collection_films for insert to authenticated with check (public.can_edit_shared_collection(collection_id));
create policy "Remove shared films as member" on public.shared_collection_films for delete to authenticated using (public.can_edit_shared_collection(collection_id));
create policy "Manage own showcase" on public.profile_showcases to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create function public.read_movie_hive_showcase(link uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('name', p.display_name, 'ticket', s.ticket, 'favorites', s.favorites)
    from public.profile_showcases s join public.profiles p on p.id = s.owner_id
    where s.token = link;
$$;
revoke all on function public.read_movie_hive_showcase(uuid) from public;
grant execute on function public.read_movie_hive_showcase(uuid) to anon, authenticated;

commit;
