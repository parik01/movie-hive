begin;

create unique index profiles_display_name_unique
  on public.profiles (lower(btrim(display_name)));

create function movie_hive_private.create_profile_for_registration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  display_name text := btrim(new.raw_user_meta_data ->> 'movie_hive_display_name');
begin
  if display_name is null or char_length(display_name) not between 1 and 60 then
    raise exception 'Movie Hive: display name required';
  end if;

  insert into public.profiles (id, username, display_name)
  values (new.id, left(replace(new.id::text, '-', ''), 24), display_name);
  return new;
end;
$$;

revoke all on function movie_hive_private.create_profile_for_registration() from public, anon, authenticated;

create trigger movie_hive_create_profile after insert on auth.users
for each row execute function movie_hive_private.create_profile_for_registration();

commit;
