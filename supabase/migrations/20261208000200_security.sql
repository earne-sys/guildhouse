-- The Guildhouse · App 0.1 · security
--
-- Row Level Security on every table. Signed-in players may READ content and
-- their own character's rows; nobody may write directly. All writes go
-- through the game-rule functions (next migration), which run as the table
-- owner and do their own checks. This is defence in depth: today the app
-- reads everything through get_state(), but later versions (realtime tavern
-- presence in App 0.3) will read tables directly.

-- Content: readable by any signed-in player.
do $$
declare
  t text;
begin
  foreach t in array array[
    'regions', 'skills', 'xp_levels', 'items', 'actions', 'action_drops', 'action_inputs',
    'action_outputs', 'achievements', 'word_templates', 'contract_templates', 'game_config'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "content is readable" on public.%I for select to authenticated using (true)', t);
  end loop;
end;
$$;

-- Characters: only your own.
alter table public.characters enable row level security;
create policy "own characters" on public.characters
  for select to authenticated
  using (account_id = (select auth.uid()));

-- Rows that belong to one of your characters.
do $$
declare
  t text;
begin
  foreach t in array array[
    'character_skills', 'inventory', 'equipment', 'activities', 'contracts', 'ledger',
    'event_participants', 'character_counters', 'character_achievements', 'character_words'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "own rows" on public.%I for select to authenticated using (character_id in (select c.id from public.characters c where c.account_id = (select auth.uid())))',
      t);
  end loop;
end;
$$;

alter table public.item_instances enable row level security;
create policy "own items" on public.item_instances
  for select to authenticated
  using (owner_id in (select c.id from public.characters c where c.account_id = (select auth.uid())));

alter table public.activity_reservations enable row level security;
create policy "own reservations" on public.activity_reservations
  for select to authenticated
  using (activity_id in (select a.id from public.activities a
                         join public.characters c on c.id = a.character_id
                         where c.account_id = (select auth.uid())));

-- Events you took part in.
alter table public.events enable row level security;
create policy "events you took part in" on public.events
  for select to authenticated
  using (id in (select p.event_id from public.event_participants p
                join public.characters c on c.id = p.character_id
                where c.account_id = (select auth.uid())));

-- No direct writes for API roles, on any table, even if a policy is added by mistake later.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke all on all tables in schema public from anon;
