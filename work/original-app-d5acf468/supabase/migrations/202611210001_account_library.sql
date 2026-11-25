begin;

create table public.account_libraries (
  account_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  content jsonb not null check (jsonb_typeof(content) = 'object' and content ->> 'version' = '1')
);

alter table public.account_libraries enable row level security;
revoke all on public.account_libraries from public, anon, authenticated;
grant select, insert, update on public.account_libraries to authenticated;

create policy "Read own library" on public.account_libraries
for select to authenticated using ((select auth.uid()) = account_id);
create policy "Create own library" on public.account_libraries
for insert to authenticated with check ((select auth.uid()) = account_id);
create policy "Update own library" on public.account_libraries
for update to authenticated using ((select auth.uid()) = account_id)
with check ((select auth.uid()) = account_id);

commit;
