begin;

create schema movie_hive_private;
revoke all on schema movie_hive_private from public, anon, authenticated;

create table movie_hive_private.registration_invites (
  code_hash bytea primary key,
  email text not null check (email = lower(btrim(email)) and position('@' in email) > 1),
  expires_at timestamptz not null,
  used_at timestamptz
);
revoke all on movie_hive_private.registration_invites from public, anon, authenticated;

create function movie_hive_private.issue_registration_invite(recipient text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  code text := replace(gen_random_uuid()::text, '-', '');
begin
  insert into movie_hive_private.registration_invites (code_hash, email, expires_at)
  values (sha256(convert_to(code, 'UTF8')), lower(btrim(recipient)), now() + interval '7 days');
  return code;
end;
$$;
revoke all on function movie_hive_private.issue_registration_invite(text) from public, anon, authenticated;

create function movie_hive_private.require_registration_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  code text := new.raw_user_meta_data ->> 'movie_hive_invite';
begin
  if code is null or code !~ '^[a-f0-9]{32}$' then
    raise exception 'Movie Hive: registration invite required';
  end if;

  update movie_hive_private.registration_invites
     set used_at = now()
   where code_hash = sha256(convert_to(code, 'UTF8'))
     and email = lower(btrim(new.email))
     and used_at is null
     and expires_at > now();

  if not found then
    raise exception 'Movie Hive: registration invite rejected';
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'movie_hive_invite';
  return new;
end;
$$;
revoke all on function movie_hive_private.require_registration_invite() from public, anon, authenticated;

create trigger movie_hive_registration_invite before insert on auth.users
for each row execute function movie_hive_private.require_registration_invite();

commit;
