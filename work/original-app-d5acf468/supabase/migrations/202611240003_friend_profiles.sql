begin;

create table public.friend_profile_visibility (
  account_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  show_favorites boolean not null default false,
  show_watchlist boolean not null default false,
  show_stats boolean not null default false
);

alter table public.friend_profile_visibility enable row level security;
revoke all on public.friend_profile_visibility from public, anon, authenticated;
grant select, insert, update on public.friend_profile_visibility to authenticated;
create policy "Manage own friend profile visibility" on public.friend_profile_visibility
  to authenticated using (account_id = (select auth.uid())) with check (account_id = (select auth.uid()));

create function public.read_movie_hive_friend_profile(friend_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with friend_profile as (
    select p.id, p.display_name, p.avatar_path,
      v.show_favorites, v.show_watchlist, v.show_stats
    from public.friend_codes c
    join public.profiles p on p.id = c.account_id
    left join public.friend_profile_visibility v on v.account_id = p.id
    where c.code = friend_code and public.is_movie_hive_friend(p.id)
  ), library as (
    select p.*,
      case when jsonb_typeof(l.content->'films') = 'object' then l.content->'films' else '{}'::jsonb end as films,
      case when jsonb_typeof(l.content->'earnedTickets') = 'array' then jsonb_array_length(l.content->'earnedTickets') else 0 end as tickets
    from friend_profile p
    left join public.account_libraries l on l.account_id = p.id
      and (p.show_favorites or p.show_watchlist or p.show_stats)
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'name', p.display_name,
    'avatarPath', p.avatar_path,
    'favorites', case when p.show_favorites then coalesce((
      select jsonb_agg(f.key::bigint order by f.key::bigint) from jsonb_each(p.films) f
      where f.key ~ '^-?[0-9]{1,15}$' and f.value->'favorite' = 'true'::jsonb
    ), '[]'::jsonb) end,
    'watchlist', case when p.show_watchlist then coalesce((
      select jsonb_agg(f.key::bigint order by f.key::bigint) from jsonb_each(p.films) f
      where f.key ~ '^-?[0-9]{1,15}$' and f.value->'watchlist' = 'true'::jsonb
    ), '[]'::jsonb) end,
    'stats', case when p.show_stats then jsonb_build_object(
      'watched', (select count(*) from jsonb_each(p.films) f where f.value->'watched' = 'true'::jsonb),
      'tickets', p.tickets
    ) end
  ))
  from library p;
$$;

create function public.can_read_movie_hive_friend_avatar(avatar_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.avatar_path = avatar_name and public.is_movie_hive_friend(p.id)
  );
$$;

revoke all on function public.read_movie_hive_friend_profile(text),
  public.can_read_movie_hive_friend_avatar(text) from public, anon, authenticated;
grant execute on function public.read_movie_hive_friend_profile(text),
  public.can_read_movie_hive_friend_avatar(text) to authenticated;

create policy "Read current friend avatar" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.can_read_movie_hive_friend_avatar(name));

commit;
