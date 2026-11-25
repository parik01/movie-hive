alter table public.profile_showcases
  add column show_stats boolean not null default false,
  add column avatar_data text check (
    avatar_data is null or (
      char_length(avatar_data) <= 48000 and avatar_data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'
    )
  );

create table public.personal_collection_shares (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  collection_id uuid not null,
  token uuid not null default gen_random_uuid() unique,
  title text not null check (char_length(title) between 1 and 60),
  description text check (char_length(description) <= 280),
  film_ids bigint[] not null check (cardinality(film_ids) <= 240),
  cover_id bigint check (cover_id is null or cover_id = any(film_ids)),
  primary key (owner_id, collection_id)
);

alter table public.personal_collection_shares enable row level security;
revoke all on public.personal_collection_shares from public, anon, authenticated;
grant select, insert, update, delete on public.personal_collection_shares to authenticated;
create policy "Manage own public collection links" on public.personal_collection_shares
  to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create or replace function public.read_movie_hive_showcase(link uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with published as (
    select s.*, p.display_name, l.content,
      case when jsonb_typeof(l.content->'films') = 'object' then l.content->'films' else '{}'::jsonb end as films,
      case when jsonb_typeof(l.content->'earnedTickets') = 'array' then l.content->'earnedTickets' else '[]'::jsonb end as tickets
    from public.profile_showcases s
    join public.profiles p on p.id = s.owner_id
    left join public.account_libraries l on l.account_id = s.owner_id
    where s.token = link
  )
  select coalesce((
    select jsonb_build_object(
      'name', s.display_name,
      'ticket', case when s.content is null then s.ticket else left(coalesce(s.content->>'featuredTicket', s.tickets ->> (-1)), 80) end,
      'favorites', case when s.content is null then to_jsonb(s.favorites) else coalesce((
        select jsonb_agg(candidate.id order by candidate.id)
        from (
          select case when f.key ~ '^-?[0-9]{1,15}$' then f.key::bigint end as id
          from jsonb_each(s.films) f
          where f.value->'favorite' = 'true'::jsonb and f.key ~ '^-?[0-9]{1,15}$'
          order by id
          limit 5
        ) candidate
      ), '[]'::jsonb) end,
      'avatar', s.avatar_data,
      'stats', case when s.show_stats and s.content is not null then jsonb_build_object(
        'watched', (select count(*) from jsonb_each(s.films) f where f.value->'watched' = 'true'::jsonb),
        'tickets', jsonb_array_length(s.tickets)
      ) end
    )
    from published s
  ), (
    select jsonb_build_object('collectionTitle', s.title, 'description', s.description, 'favorites', s.film_ids, 'cover', s.cover_id)
    from public.personal_collection_shares s
    left join public.account_libraries l on l.account_id = s.owner_id
    where s.token = link and not coalesce(l.content->'deletedCollections' ? s.collection_id::text, false)
  ));
$$;
revoke all on function public.read_movie_hive_showcase(uuid) from public;
grant execute on function public.read_movie_hive_showcase(uuid) to anon, authenticated;
