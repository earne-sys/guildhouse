-- The Guildhouse · App 0.1 · core schema
--
-- Three groups of tables:
--   1. Content: reference data generated from src/content by `npm run content` (supabase/seed.sql).
--   2. Characters and their possessions: skills, inventory, tools, activities, contracts.
--   3. History: an append-only record of what actually happened (events, achievements,
--      Earned Words, counters, ledger). Later systems (Earned Words in the tavern, Echoes
--      of History, shared memories, legacy) are built on these, so rows here are never edited.
--
-- Clients never write to any table directly. Every change goes through the
-- SECURITY DEFINER functions in 20261208000300_game_rules.sql.

create schema if not exists game_private;
revoke all on schema game_private from public;

-- ---------------------------------------------------------------------------
-- 1. Content
-- ---------------------------------------------------------------------------

create table public.regions (
  id text primary key,
  sort_order int not null default 0
);

create table public.skills (
  id text primary key,
  kind text not null check (kind in ('gathering', 'crafting')),
  sort_order int not null,
  max_level int not null check (max_level between 2 and 200),
  tool_slot text
);

create table public.xp_levels (
  level int primary key check (level between 1 and 200),
  xp_total bigint not null check (xp_total >= 0)
);

create table public.items (
  id text primary key,
  category text not null,
  stackable boolean not null,
  rarity text not null check (rarity in ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical', 'historical')),
  value int not null default 0 check (value >= 0),
  tool_slot text,
  tool_tier int,
  time_factor numeric(4, 3),
  use_skill text references public.skills (id),
  use_level int,
  check ((tool_slot is null) = (tool_tier is null)),
  check (tool_slot is null or (not stackable and time_factor > 0 and use_skill is not null and use_level >= 1))
);

create table public.actions (
  id text primary key,
  skill_id text not null references public.skills (id),
  kind text not null check (kind in ('gather', 'craft')),
  region_id text not null references public.regions (id),
  level_req int not null check (level_req >= 1),
  seconds int not null check (seconds > 0),
  xp int not null check (xp >= 0),
  success_base numeric(4, 3),
  success_per_level numeric(5, 4),
  success_max numeric(4, 3),
  tool_slot text,
  sort_order int not null default 0,
  check (kind = 'craft' or (success_base > 0 and success_max <= 1 and success_base <= success_max))
);

create table public.action_drops (
  action_id text not null references public.actions (id) on delete cascade,
  item_id text not null references public.items (id),
  mode text not null check (mode in ('main', 'bonus')),
  weight int check (weight > 0),
  chance numeric(6, 5) check (chance > 0 and chance <= 1),
  qty_min int not null default 1 check (qty_min >= 1),
  qty_max int not null default 1,
  primary key (action_id, item_id),
  check (qty_max >= qty_min),
  check ((mode = 'main' and weight is not null) or (mode = 'bonus' and chance is not null))
);

create table public.action_inputs (
  action_id text not null references public.actions (id) on delete cascade,
  item_id text not null references public.items (id),
  qty int not null check (qty > 0),
  primary key (action_id, item_id)
);

create table public.action_outputs (
  action_id text not null references public.actions (id) on delete cascade,
  item_id text not null references public.items (id),
  qty int not null check (qty > 0),
  primary key (action_id, item_id)
);

create table public.achievements (
  id text primary key,
  category text not null,
  rarity text not null,
  conditions jsonb not null,
  sort_order int not null default 0
);

create table public.word_templates (
  id text primary key,
  tone text not null,
  rarity text not null,
  conditions jsonb not null,
  sort_order int not null default 0
);

create table public.contract_templates (
  id text primary key,
  giver text not null,
  item_id text not null references public.items (id),
  qty int not null check (qty > 0),
  reward_coins int not null check (reward_coins >= 0),
  skill_id text not null references public.skills (id),
  min_level int not null default 1,
  weight int not null default 10 check (weight > 0)
);

create table public.game_config (
  key text primary key,
  value jsonb not null
);

-- ---------------------------------------------------------------------------
-- 2. Characters and possessions
-- ---------------------------------------------------------------------------

-- The account (auth.users) persists; characters may die (App 0.7) and be
-- succeeded (App 0.8). Only one living character per account.
create table public.characters (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 20),
  portrait jsonb not null,
  region_id text not null references public.regions (id),
  life_status text not null default 'alive' check (life_status in ('alive', 'deceased')),
  predecessor_id uuid references public.characters (id),
  chosen_words text references public.word_templates (id),
  created_at timestamptz not null default now(),
  died_at timestamptz,
  check ((life_status = 'deceased') = (died_at is not null))
);

create unique index characters_one_alive_per_account on public.characters (account_id) where life_status = 'alive';

create table public.character_skills (
  character_id uuid not null references public.characters (id) on delete cascade,
  skill_id text not null references public.skills (id),
  xp bigint not null default 0 check (xp >= 0),
  level int not null default 1 check (level >= 1),
  primary key (character_id, skill_id)
);

-- Stackable items (resources, coins, curios).
create table public.inventory (
  character_id uuid not null references public.characters (id) on delete cascade,
  item_id text not null references public.items (id),
  qty bigint not null check (qty >= 0),
  primary key (character_id, item_id)
);

-- Unique items (tools) with provenance: who made it, when, where.
create table public.item_instances (
  id uuid primary key default gen_random_uuid(),
  item_id text not null references public.items (id),
  owner_id uuid references public.characters (id) on delete cascade,
  status text not null default 'owned' check (status in ('owned', 'destroyed')),
  created_at timestamptz not null default now(),
  origin jsonb not null
);

create index item_instances_owner on public.item_instances (owner_id) where status = 'owned';

create table public.equipment (
  character_id uuid not null references public.characters (id) on delete cascade,
  slot text not null,
  instance_id uuid not null unique references public.item_instances (id),
  primary key (character_id, slot)
);

-- Timed activities. The server stores start and end times; results are
-- worked out from server time when the player collects, exactly once.
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  action_id text not null references public.actions (id),
  status text not null default 'running' check (status in ('running', 'claimed')),
  started_at timestamptz not null,
  ends_at timestamptz not null,
  planned_count int,
  snapshot jsonb not null,
  seed bigint not null,
  claimed_at timestamptz,
  result jsonb,
  check (ends_at > started_at),
  check ((status = 'claimed') = (claimed_at is not null and result is not null))
);

create unique index activities_one_running on public.activities (character_id) where status = 'running';
create index activities_by_character on public.activities (character_id, started_at desc);

-- Materials held for a crafting activity until it is collected.
create table public.activity_reservations (
  activity_id uuid not null references public.activities (id) on delete cascade,
  item_id text not null references public.items (id),
  qty bigint not null check (qty > 0),
  primary key (activity_id, item_id)
);

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  template_id text not null references public.contract_templates (id),
  status text not null default 'open' check (status in ('open', 'fulfilled', 'set_aside')),
  posted_at timestamptz not null default now(),
  closed_at timestamptz,
  result jsonb
);

create unique index contracts_one_open_per_template on public.contracts (character_id, template_id) where status = 'open';

-- ---------------------------------------------------------------------------
-- 3. History (append-only)
-- ---------------------------------------------------------------------------

-- Every movement of an item, grouped by transaction. inventory.qty always
-- equals the sum of a character's ledger deltas for that item.
create table public.ledger (
  id bigint generated always as identity primary key,
  tx_id uuid not null,
  at timestamptz not null default now(),
  character_id uuid not null references public.characters (id) on delete cascade,
  item_id text not null references public.items (id),
  delta bigint not null check (delta <> 0),
  instance_id uuid references public.item_instances (id) on delete cascade,
  reason text not null,
  ref_id uuid
);

create index ledger_by_character on public.ledger (character_id, id desc);

-- A verified fact about the world. `facts` is typed by `type` and
-- `schema_version` (see docs/history-model.md). Participants carry roles so
-- the same event can later be remembered differently by different characters.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  world_id text not null,
  type text not null,
  schema_version int not null default 1,
  occurred_at timestamptz not null default now(),
  region_id text references public.regions (id),
  facts jsonb not null default '{}'::jsonb
);

create index events_by_type on public.events (type, occurred_at);

create table public.event_participants (
  event_id uuid not null references public.events (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  role text not null,
  primary key (event_id, character_id)
);

create index event_participants_by_character on public.event_participants (character_id, event_id);

-- Running totals derived from events, for fast condition checks.
create table public.character_counters (
  character_id uuid not null references public.characters (id) on delete cascade,
  key text not null,
  value bigint not null default 0,
  primary key (character_id, key)
);

create table public.character_achievements (
  character_id uuid not null references public.characters (id) on delete cascade,
  achievement_id text not null references public.achievements (id),
  unlocked_at timestamptz not null default now(),
  event_id uuid not null references public.events (id),
  evidence_event_id uuid references public.events (id),
  primary key (character_id, achievement_id)
);

create table public.character_words (
  character_id uuid not null references public.characters (id) on delete cascade,
  template_id text not null references public.word_templates (id),
  earned_at timestamptz not null default now(),
  event_id uuid not null references public.events (id),
  primary key (character_id, template_id)
);

-- History rows are never edited. (They are only removed together with the
-- account, through the cascades above.)
create function game_private.forbid_update() returns trigger
language plpgsql
as $$
begin
  raise exception using errcode = 'P0001', message = 'HISTORY_IS_IMMUTABLE', detail = tg_table_name;
end;
$$;

create trigger ledger_immutable before update on public.ledger
  for each row execute function game_private.forbid_update();
create trigger events_immutable before update on public.events
  for each row execute function game_private.forbid_update();
create trigger event_participants_immutable before update on public.event_participants
  for each row execute function game_private.forbid_update();
create trigger character_achievements_immutable before update on public.character_achievements
  for each row execute function game_private.forbid_update();
create trigger character_words_immutable before update on public.character_words
  for each row execute function game_private.forbid_update();
