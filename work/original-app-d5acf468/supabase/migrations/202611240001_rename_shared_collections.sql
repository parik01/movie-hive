begin;

grant update (title) on public.shared_collections to authenticated;

create policy "Rename owned collection" on public.shared_collections
for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

commit;
