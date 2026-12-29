-- Friend requests with consent, removable friends and posts, week-long invitations, account deletion.
-- Safe to apply before the new site version: previously published functions keep their names and results.
begin;

-- Friend requests ---------------------------------------------------------------------------
create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (sender_id, recipient_id),
  check (sender_id <> recipient_id)
);
create index friend_requests_recipient on public.friend_requests (recipient_id, created_at desc);
alter table public.friend_requests enable row level security;
revoke all on public.friend_requests from public, anon, authenticated;

create function public.request_friend_by_code(friend_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  target uuid;
begin
  if caller is null or not exists (select 1 from public.profiles p where p.id = caller)
    or friend_code is null or friend_code !~ '^[0-9A-F]{8}$' then
    return 'not_found';
  end if;
  select c.account_id into target from public.friend_codes c where c.code = friend_code;
  if target is null or target = caller then return 'not_found'; end if;
  if public.is_movie_hive_friend(target) then return 'friends'; end if;

  -- Both people asked each other: that is already an agreement.
  if exists (select 1 from public.friend_requests r where r.sender_id = target and r.recipient_id = caller) then
    delete from public.friend_requests r
      where (r.sender_id = target and r.recipient_id = caller) or (r.sender_id = caller and r.recipient_id = target);
    insert into public.friend_links (account_a, account_b)
      values (least(caller, target), greatest(caller, target)) on conflict do nothing;
    return 'friends';
  end if;
  if (select count(*) from public.friend_requests r where r.sender_id = caller) >= 30 then return 'limit'; end if;
  insert into public.friend_requests (sender_id, recipient_id) values (caller, target) on conflict do nothing;
  return 'requested';
end;
$$;

-- The previous direct-add function now only asks, so it cannot be used to skip consent.
create or replace function public.add_friend_by_code(friend_code text) returns boolean
language sql security definer set search_path = '' as $$
  select public.request_friend_by_code(friend_code) in ('requested', 'friends');
$$;

create function public.get_friend_requests() returns table(id uuid, name text, incoming boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, p.display_name, r.recipient_id = auth.uid()
  from public.friend_requests r
  join public.profiles p on p.id = case when r.recipient_id = auth.uid() then r.sender_id else r.recipient_id end
  where auth.uid() in (r.sender_id, r.recipient_id)
  order by r.created_at desc;
$$;

-- The recipient accepts or declines; the sender may only withdraw.
create function public.answer_friend_request(request_id uuid, accept boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  found_request public.friend_requests;
begin
  if caller is null then return false; end if;
  delete from public.friend_requests r
    where r.id = request_id and (r.recipient_id = caller or (r.sender_id = caller and accept is not true))
    returning * into found_request;
  if found_request.id is null then return false; end if;
  if accept is true then
    insert into public.friend_links (account_a, account_b)
      values (least(found_request.sender_id, caller), greatest(found_request.sender_id, caller)) on conflict do nothing;
  end if;
  return true;
end;
$$;

create function public.remove_friend(friend_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  target uuid;
begin
  select c.account_id into target from public.friend_codes c where c.code = friend_code;
  if caller is null or target is null then return false; end if;
  delete from public.friend_links l where l.account_a = least(caller, target) and l.account_b = greatest(caller, target);
  if not found then return false; end if;
  delete from public.friend_watch_invites i where i.status = 'pending'
    and ((i.sender_id = caller and i.recipient_id = target) or (i.sender_id = target and i.recipient_id = caller));
  return true;
end;
$$;

revoke all on function public.request_friend_by_code(text), public.add_friend_by_code(text), public.get_friend_requests(),
  public.answer_friend_request(uuid, boolean), public.remove_friend(text) from public, anon, authenticated;
grant execute on function public.request_friend_by_code(text), public.add_friend_by_code(text), public.get_friend_requests(),
  public.answer_friend_request(uuid, boolean), public.remove_friend(text) to authenticated;

-- Own posts can be removed from the feed ------------------------------------------------------
grant delete on public.friend_activity to authenticated;
create policy "Delete own activity" on public.friend_activity for delete to authenticated
using (author_id = (select auth.uid()));

-- Personal invitations: one person each, a week long, several at once --------------------------
create table movie_hive_private.account_invites (
  id uuid primary key default gen_random_uuid(),
  code_hash bytea not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
revoke all on movie_hive_private.account_invites from public, anon, authenticated;

create function public.movie_hive_create_invite() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  code text := replace(gen_random_uuid()::text, '-', '');
  invite movie_hive_private.account_invites;
begin
  if not public.movie_hive_can_issue_invites() then
    raise exception 'Movie Hive: administrator required' using errcode = '42501';
  end if;
  delete from movie_hive_private.account_invites where expires_at <= clock_timestamp();
  if (select count(*) from movie_hive_private.account_invites) >= 20 then
    raise exception 'Movie Hive: too many invitations' using errcode = 'P0001';
  end if;
  insert into movie_hive_private.account_invites (code_hash, expires_at)
    values (sha256(convert_to(code, 'UTF8')), clock_timestamp() + interval '7 days') returning * into invite;
  return jsonb_build_object('id', invite.id, 'code', code, 'expires_at', invite.expires_at);
end;
$$;

create function public.movie_hive_list_invites() returns table(id uuid, created_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.created_at, i.expires_at from movie_hive_private.account_invites i
  where public.movie_hive_can_issue_invites() and i.expires_at > now() order by i.created_at desc;
$$;

create function public.movie_hive_revoke_invite(invite_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.movie_hive_can_issue_invites() then return false; end if;
  delete from movie_hive_private.account_invites i where i.id = invite_id;
  return found;
end;
$$;

revoke all on function public.movie_hive_create_invite(), public.movie_hive_list_invites(), public.movie_hive_revoke_invite(uuid)
  from public, anon, authenticated;
grant execute on function public.movie_hive_create_invite(), public.movie_hive_list_invites(), public.movie_hive_revoke_invite(uuid)
  to authenticated;

create or replace function movie_hive_private.require_registration_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner_code text := new.raw_user_meta_data ->> 'movie_hive_owner_setup';
  guest_code text := new.raw_user_meta_data ->> 'movie_hive_invite';
begin
  if owner_code is not null then
    update movie_hive_private.account_owner
       set user_id = new.id, setup_email = null, setup_hash = null, setup_expires_at = null
     where singleton
       and user_id is null
       and setup_email = lower(btrim(new.email))
       and setup_hash = sha256(convert_to(owner_code, 'UTF8'))
       and setup_expires_at > clock_timestamp();
  else
    delete from movie_hive_private.account_invites
     where code_hash = sha256(convert_to(guest_code, 'UTF8')) and expires_at > clock_timestamp();
    if not found then
      -- Ten-minute codes from the previous version stay valid until they expire.
      delete from movie_hive_private.active_registration_invite
       where singleton
         and code_hash = sha256(convert_to(guest_code, 'UTF8'))
         and expires_at > clock_timestamp();
    end if;
  end if;

  if not found then
    raise exception 'Movie Hive: registration invite rejected';
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'movie_hive_invite' - 'movie_hive_owner_setup';
  return new;
end;
$$;

-- Account deletion ----------------------------------------------------------------------------
-- Every personal table references auth.users or profiles with "on delete cascade".
create function public.delete_movie_hive_account() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if exists (select 1 from movie_hive_private.account_owner o where o.user_id = caller) then
    raise exception 'Movie Hive: owner account cannot be deleted here' using errcode = 'P0001';
  end if;
  delete from auth.users u where u.id = caller;
  return found;
end;
$$;
revoke all on function public.delete_movie_hive_account() from public, anon, authenticated;
grant execute on function public.delete_movie_hive_account() to authenticated;

commit;
