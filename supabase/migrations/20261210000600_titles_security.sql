-- The Guildhouse · App 0.1 · titles: security
--
-- Same rules as before: players read content and their own rows, and nobody writes directly.

alter table public.titles enable row level security;
create policy "content is readable" on public.titles
  for select to authenticated
  using (true);

alter table public.character_titles enable row level security;
create policy "own rows" on public.character_titles
  for select to authenticated
  using (character_id in (select c.id from public.characters c where c.account_id = (select auth.uid())));

-- Strangers stay strangers (design rule 5): a player sees only their own first-ever titles.
alter table public.world_firsts enable row level security;
create policy "own rows" on public.world_firsts
  for select to authenticated
  using (character_id in (select c.id from public.characters c where c.account_id = (select auth.uid())));

revoke insert, update, delete, truncate on public.titles, public.character_titles, public.world_firsts from anon, authenticated;
revoke all on public.titles, public.character_titles, public.world_firsts from anon;
