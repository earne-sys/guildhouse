-- The Guildhouse · App 0.1 · paths (specialisation): security
--
-- Same rules as 20261208000200_security.sql for the new tables: players may read content and
-- their own rows, and nobody may write directly.

alter table public.paths enable row level security;
create policy "content is readable" on public.paths
  for select to authenticated
  using (true);

alter table public.character_paths enable row level security;
create policy "own rows" on public.character_paths
  for select to authenticated
  using (character_id in (select c.id from public.characters c where c.account_id = (select auth.uid())));

alter table public.dynasties enable row level security;
create policy "own dynasties" on public.dynasties
  for select to authenticated
  using (account_id = (select auth.uid()));

-- New tables get Supabase's default grants; take the write ones away again.
revoke insert, update, delete, truncate on public.paths, public.character_paths, public.dynasties from anon, authenticated;
revoke all on public.paths, public.character_paths, public.dynasties from anon;
