-- The Guildhouse · App 0.1 · titles: schema
--
-- Profession Title System (10 December 2026). Three categories of title:
--   profession  from active skill levels: 15 milestones per profession (1, 10, 20 … 95, 99);
--   historical  from verified deeds; a first-ever title goes to one character per world;
--   political   from appointments (later versions).
-- A title is a name, never a permission: authority, military command and territory will come
-- from appointments, never from a title. ("Royal Envoy" is skill, not an appointment.)
--
-- Content: public.titles (src/content/titles.ts). History, append-only:
--   public.character_titles  every title a character has ever earned, kept after a profession
--                            change (the current title is worked out from active levels);
--   public.world_firsts      one row per first-ever title per world; the primary key makes the
--                            claim atomic.

create table public.titles (
  id text primary key,
  category text not null check (category in ('profession', 'historical', 'political')),
  -- Profession titles: the profession (path) and the level from which the title applies.
  path_id text references public.paths (id),
  min_level int check (min_level between 1 and 200),
  -- Text by id: the app shows the name from its translations (titles.<id>).
  name_key text not null,
  rarity text not null check (rarity in ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'ascendant')),
  introduced_in text not null,
  enabled boolean not null default false,
  world_first boolean not null default false,
  -- Historical titles: the condition language of achievements (game_private.check_condition).
  conditions jsonb,
  sort_order int not null default 0,
  check (category <> 'profession' or (path_id is not null and min_level is not null)),
  check (category <> 'historical' or conditions is not null),
  unique (path_id, min_level)
);

create table public.character_titles (
  character_id uuid not null references public.characters (id) on delete cascade,
  title_id text not null references public.titles (id),
  unlocked_at timestamptz not null default now(),
  -- Profession titles: the skill's active level and its role when the title was first earned.
  level int,
  role text,
  event_id uuid not null references public.events (id),
  evidence_event_id uuid references public.events (id),
  primary key (character_id, title_id)
);

create trigger character_titles_immutable before update on public.character_titles
  for each row execute function game_private.forbid_update();

create table public.world_firsts (
  world_id text not null,
  title_id text not null references public.titles (id),
  character_id uuid not null references public.characters (id) on delete cascade,
  claimed_at timestamptz not null default now(),
  event_id uuid not null references public.events (id),
  primary key (world_id, title_id)
);

create trigger world_firsts_immutable before update on public.world_firsts
  for each row execute function game_private.forbid_update();

-- A player may hide their titles from others. Nobody else sees a character yet (App 0.3), but
-- the choice is stored now so that later versions respect it.
alter table public.characters add column titles_hidden boolean not null default false;

-- Achievements that are no longer awarded, kept for the characters who earned them (the first
-- rank ladder, replaced by profession titles).
alter table public.achievements add column retired boolean not null default false;
