begin;

create table movie_hive_private.account_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid references auth.users(id) deferrable initially deferred,
  setup_email text,
  setup_hash bytea,
  setup_expires_at timestamptz
);

create table movie_hive_private.active_registration_invite (
  singleton boolean primary key default true check (singleton),
  code_hash bytea not null,
  expires_at timestamptz not null
);

revoke all on movie_hive_private.account_owner, movie_hive_private.active_registration_invite
  from public, anon, authenticated;

create function movie_hive_private.prepare_owner_setup(recipient text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  code text := replace(gen_random_uuid()::text, '-', '');
  email text := lower(btrim(recipient));
begin
  if email is null or position('@' in email) <= 1 then
    raise exception 'Movie Hive: valid owner email required';
  end if;

  insert into movie_hive_private.account_owner as owner (setup_email, setup_hash, setup_expires_at)
  values (email, sha256(convert_to(code, 'UTF8')), clock_timestamp() + interval '30 minutes')
  on conflict (singleton) do update
    set setup_email = excluded.setup_email,
        setup_hash = excluded.setup_hash,
        setup_expires_at = clock_timestamp() + interval '30 minutes'
    where owner.user_id is null;

  if not found then
    raise exception 'Movie Hive: owner already registered';
  end if;
  return code;
end;
$$;

revoke all on function movie_hive_private.prepare_owner_setup(text) from public, anon, authenticated;

create function public.movie_hive_can_issue_invites()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from movie_hive_private.account_owner where user_id = auth.uid()
  );
$$;

create function public.movie_hive_generate_invite()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  code text := replace(gen_random_uuid()::text, '-', '');
  valid_until timestamptz;
begin
  if not public.movie_hive_can_issue_invites() then
    raise exception 'Movie Hive: administrator required' using errcode = '42501';
  end if;

  insert into movie_hive_private.active_registration_invite (code_hash, expires_at)
  values (sha256(convert_to(code, 'UTF8')), clock_timestamp() + interval '10 minutes')
  on conflict (singleton) do update
    set code_hash = excluded.code_hash, expires_at = clock_timestamp() + interval '10 minutes'
  returning expires_at into valid_until;

  return jsonb_build_object('code', code, 'expires_at', valid_until);
end;
$$;

revoke all on function public.movie_hive_can_issue_invites(), public.movie_hive_generate_invite()
  from public, anon, authenticated;
grant execute on function public.movie_hive_can_issue_invites(), public.movie_hive_generate_invite()
  to authenticated;

create or replace function movie_hive_private.require_registration_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
    delete from movie_hive_private.active_registration_invite
     where singleton
       and code_hash = sha256(convert_to(guest_code, 'UTF8'))
       and expires_at > clock_timestamp();
  end if;

  if not found then
    raise exception 'Movie Hive: registration invite rejected';
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'movie_hive_invite' - 'movie_hive_owner_setup';
  return new;
end;
$$;

drop function movie_hive_private.issue_registration_invite(text);

commit;
