-- The Guildhouse · App 0.1 · paths (specialisation): schema
--
-- Every character chooses a primary profession (a path) and one secondary specialisation.
-- A skill can then only be mastered so far: primary 99, secondary 60, everything else 40
-- (game_config 'mastery', from src/content/config.ts). The rules are in
-- 20261210000300_paths_game_rules.sql.
--
-- Prepared here for later versions:
--   * profession changes ("The Calling"): every choice is kept in character_paths, and
--     experience above a skill's new limit is archived (character_skills.archived_xp), not lost;
--   * succession and dynasties: every character belongs to a dynasty and has a generation
--     (characters.predecessor_id already exists).
--
-- Characters created before this migration have no path yet; they choose one the next time
-- they play (public.choose_path).

-- ---------------------------------------------------------------------------
-- Content
-- ---------------------------------------------------------------------------

-- A path masters one skill. Paths whose skill doesn't exist yet (Warrior, Merchant, Scholar,
-- Diplomat) are listed but not playable.
create table public.paths (
  id text primary key,
  skill_id text unique references public.skills (id),
  playable boolean not null default false,
  sort_order int not null default 0,
  check (not playable or skill_id is not null)
);

-- Specialist work: 'primary' needs the action's skill as the primary profession; 'any' also
-- accepts it as the secondary specialisation. Null: open to everyone.
alter table public.actions
  add column specialist text check (specialist in ('primary', 'any'));

-- ---------------------------------------------------------------------------
-- Characters
-- ---------------------------------------------------------------------------

-- A dynasty is a line of characters on one account (App 0.8: succession). The first character
-- founds it; a successor continues it with generation + 1.
create table public.dynasties (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  name text,
  founded_at timestamptz not null default now()
);

create index dynasties_by_account on public.dynasties (account_id);

alter table public.characters
  add column primary_path text references public.paths (id),
  add column secondary_path text references public.paths (id),
  -- When the character first chose a path; the free change window starts here.
  add column path_chosen_at timestamptz,
  add column dynasty_id uuid references public.dynasties (id) on delete cascade,
  add column generation int not null default 1 check (generation >= 1);

alter table public.characters
  add constraint characters_paths_together check ((primary_path is null) = (secondary_path is null)),
  add constraint characters_paths_distinct check (primary_path <> secondary_path),
  add constraint characters_path_chosen_at check ((primary_path is null) = (path_chosen_at is null));

-- Existing characters each found their own dynasty, using their id as its id.
insert into public.dynasties (id, account_id, founded_at)
select c.id, c.account_id, c.created_at from public.characters c;

update public.characters set dynasty_id = id;

alter table public.characters alter column dynasty_id set not null;

-- Experience above the current limit, kept from an earlier path. It comes back if a later
-- choice raises the limit again.
alter table public.character_skills
  add column archived_xp bigint not null default 0 check (archived_xp >= 0);

-- ---------------------------------------------------------------------------
-- History (append-only)
-- ---------------------------------------------------------------------------

-- Every path a character has chosen, with the event that records it.
--   creation      chosen with the character
--   first_choice  a character from before paths chose one
--   free_change   changed within the free window after the first choice
--   calling       reserved: a formal change of profession (The Calling, later)
--   succession    reserved: a successor's path (App 0.8)
create table public.character_paths (
  id bigint generated always as identity primary key,
  character_id uuid not null references public.characters (id) on delete cascade,
  primary_path text not null references public.paths (id),
  secondary_path text not null references public.paths (id),
  reason text not null check (reason in ('creation', 'first_choice', 'free_change', 'calling', 'succession')),
  chosen_at timestamptz not null default now(),
  event_id uuid not null references public.events (id),
  check (primary_path <> secondary_path)
);

create index character_paths_by_character on public.character_paths (character_id, id);

create trigger character_paths_immutable before update on public.character_paths
  for each row execute function game_private.forbid_update();

-- ---------------------------------------------------------------------------
-- Content clean-up
-- ---------------------------------------------------------------------------

-- With mastery limits the highest total level is 99 + 60 + 4 × 40 = 319, so these two
-- milestones can never unlock. They left src/content in the same change; the seed only adds
-- and updates, so remove them here (unless someone somehow holds one).
delete from public.achievements a
where a.id in ('total_level_400', 'total_level_500')
  and not exists (select 1 from public.character_achievements ca where ca.achievement_id = a.id);
