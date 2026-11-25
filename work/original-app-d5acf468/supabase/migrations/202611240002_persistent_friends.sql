begin;

create table public.friend_codes (
  account_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique check (code ~ '^[0-9A-F]{8}$')
);

create table public.friend_links (
  account_a uuid not null references public.profiles(id) on delete cascade,
  account_b uuid not null references public.profiles(id) on delete cascade,
  primary key (account_a, account_b),
  check (account_a < account_b)
);

create index friend_links_account_b on public.friend_links (account_b, account_a);

alter table public.friend_codes enable row level security;
alter table public.friend_links enable row level security;
revoke all on public.friend_codes, public.friend_links from public, anon, authenticated;

create function public.get_friends_directory()
returns table(account_id uuid, code text, name text)
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not exists (select 1 from public.profiles p where p.id = caller) then
    return;
  end if;

  loop
    exit when exists (select 1 from public.friend_codes c where c.account_id = caller);
    insert into public.friend_codes (account_id, code)
    values (caller, upper(left(gen_random_uuid()::text, 8)))
    on conflict do nothing;
  end loop;

  return query
  select p.id, c.code, p.display_name
  from public.friend_codes c
  join public.profiles p on p.id = c.account_id
  where c.account_id = caller
    or c.account_id in (select f.account_b from public.friend_links f where f.account_a = caller)
    or c.account_id in (select f.account_a from public.friend_links f where f.account_b = caller)
  order by p.display_name, p.id;
end;
$$;

create function public.add_friend_by_code(friend_code text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  target uuid;
begin
  if caller is null or not exists (select 1 from public.friend_codes c where c.account_id = caller)
    or friend_code is null or friend_code !~ '^[0-9A-F]{8}$' then
    return false;
  end if;

  select c.account_id into target from public.friend_codes c where c.code = friend_code;
  if target is null or target = caller then
    return false;
  end if;

  insert into public.friend_links (account_a, account_b)
  values (least(caller, target), greatest(caller, target))
  on conflict do nothing;
  return true;
end;
$$;

revoke all on function public.get_friends_directory(), public.add_friend_by_code(text) from public, anon;
grant execute on function public.get_friends_directory(), public.add_friend_by_code(text) to authenticated;

create function public.is_movie_hive_friend(other_account uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friend_links
    where account_a = least(auth.uid(), other_account)
      and account_b = greatest(auth.uid(), other_account)
      and auth.uid() is not null
  );
$$;

revoke all on function public.is_movie_hive_friend(uuid) from public, anon;
grant execute on function public.is_movie_hive_friend(uuid) to authenticated;

create table public.friend_activity (
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  film_id bigint not null,
  film jsonb not null check (jsonb_typeof(film) = 'object' and octet_length(film::text) <= 8192),
  watched boolean not null,
  rating numeric check (rating > 0 and rating <= 5),
  review text check (char_length(review) <= 2000),
  created_at timestamptz not null default now(),
  primary key (author_id, film_id),
  check (watched or rating is not null or nullif(btrim(review), '') is not null)
);
create index friend_activity_recent on public.friend_activity (created_at desc);

create table public.friend_watch_invites (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  film_id bigint not null,
  film jsonb not null check (jsonb_typeof(film) = 'object' and octet_length(film::text) <= 8192),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create unique index friend_watch_invites_pending
  on public.friend_watch_invites (sender_id, recipient_id, film_id) where status = 'pending';
create index friend_watch_invites_sender on public.friend_watch_invites (sender_id, created_at desc);
create index friend_watch_invites_recipient on public.friend_watch_invites (recipient_id, created_at desc);

alter table public.friend_activity enable row level security;
alter table public.friend_watch_invites enable row level security;
revoke all on public.friend_activity, public.friend_watch_invites from public, anon, authenticated;
grant select, insert on public.friend_activity to authenticated;
grant update (author_id, film_id, film, watched, rating, review, created_at) on public.friend_activity to authenticated;
grant select on public.friend_watch_invites to authenticated;
grant insert (recipient_id, film_id, film) on public.friend_watch_invites to authenticated;
grant update (status) on public.friend_watch_invites to authenticated;

create policy "Read own and friends activity" on public.friend_activity for select to authenticated
using (author_id = (select auth.uid()) or public.is_movie_hive_friend(author_id));
create policy "Publish own activity" on public.friend_activity for insert to authenticated
with check (author_id = (select auth.uid()));
create policy "Update own activity" on public.friend_activity for update to authenticated
using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));

create policy "Read own watch invitations" on public.friend_watch_invites for select to authenticated
using ((select auth.uid()) in (sender_id, recipient_id));
create policy "Invite a friend to watch" on public.friend_watch_invites for insert to authenticated
with check (sender_id = (select auth.uid()) and public.is_movie_hive_friend(recipient_id));
create policy "Reply to own pending invitation" on public.friend_watch_invites for update to authenticated
using (recipient_id = (select auth.uid()) and status = 'pending')
with check (recipient_id = (select auth.uid()) and status in ('accepted', 'declined'));

commit;
