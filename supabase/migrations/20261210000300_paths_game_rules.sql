-- The Guildhouse · App 0.1 · paths (specialisation): rules
--
-- Mastery limits (game_config 'mastery') are enforced in three places:
--   * game_private.grant_xp: experience stops at the skill's limit for the character; the rest
--     is not gained (every XP gain goes through it, starting with claim_activity);
--   * game_private.apply_mastery: after a path is chosen or changed, experience above a skill's
--     new limit is archived (character_skills.archived_xp), and archived experience comes back
--     where a later choice raises the limit;
--   * a guard trigger on character_skills: no write may leave a skill above its limit.
-- Specialist work is checked in start_activity; professional titles, achievements and Earned
-- Words use the new 'path' condition.
--
-- Functions replaced here keep their signatures (and grants), except create_character, which
-- now takes the two paths (grants in 20261210000400_paths_api_grants.sql).

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- What a skill is to a character: 'primary', 'secondary', 'general', or 'unassigned' for a
-- character from before paths who hasn't chosen one yet.
create function game_private.skill_role(p_char uuid, p_skill text)
returns text
language sql
stable
set search_path = ''
as $$
  select case
           when c.primary_path is null then 'unassigned'
           when pp.skill_id = p_skill then 'primary'
           when sp.skill_id = p_skill then 'secondary'
           else 'general'
         end
  from public.characters c
  left join public.paths pp on pp.id = c.primary_path
  left join public.paths sp on sp.id = c.secondary_path
  where c.id = p_char
$$;

-- The highest level a skill can reach in a role, from game_config 'mastery' and never above the
-- skill's own max_level. 'unassigned' has no limit of its own.
create function game_private.cap_for_role(p_skill text, p_role text)
returns int
language sql
stable
set search_path = ''
as $$
  select least(s.max_level,
               case p_role
                 when 'primary' then (game_private.config('mastery') ->> 'primary')::int
                 when 'secondary' then (game_private.config('mastery') ->> 'secondary')::int
                 when 'general' then (game_private.config('mastery') ->> 'general')::int
               end)
  from public.skills s
  where s.id = p_skill
$$;

create function game_private.skill_cap(p_char uuid, p_skill text)
returns int
language sql
stable
set search_path = ''
as $$
  select game_private.cap_for_role(p_skill, game_private.skill_role(p_char, p_skill))
$$;

create function game_private.xp_for_level(p_level int)
returns bigint
language sql
stable
set search_path = ''
as $$
  select xp_total from public.xp_levels where level = p_level
$$;

-- No write may leave a skill above the character's limit for it.
create function game_private.guard_skill_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_cap int := game_private.skill_cap(new.character_id, new.skill_id);
begin
  if new.level > v_cap or new.xp > game_private.xp_for_level(v_cap) then
    raise exception using errcode = 'P0001', message = 'OVER_CAP', detail = new.skill_id || ':' || v_cap;
  end if;
  return new;
end;
$$;

create trigger character_skills_within_cap before insert or update on public.character_skills
  for each row execute function game_private.guard_skill_cap();

-- Adds experience to one skill, up to the character's limit for it. Returns the levels before
-- and after, the experience gained, and what was beyond the limit (not gained).
create function game_private.grant_xp(p_char uuid, p_skill text, p_xp bigint)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_cap int := game_private.skill_cap(p_char, p_skill);
  v_cap_xp bigint := game_private.xp_for_level(v_cap);
  v_offered bigint := greatest(coalesce(p_xp, 0), 0);
  v_level int;
  v_xp bigint;
  v_new_xp bigint;
  v_level_to int;
begin
  select level, xp into v_level, v_xp from public.character_skills
  where character_id = p_char and skill_id = p_skill
  for update;
  if v_level is null then
    perform game_private.raise_error('NOT_FOUND', p_skill);
  end if;

  v_new_xp := greatest(v_xp, least(v_xp + v_offered, coalesce(v_cap_xp, v_xp + v_offered)));
  v_level_to := game_private.level_for_xp(v_new_xp, v_cap);
  if v_new_xp <> v_xp or v_level_to <> v_level then
    update public.character_skills set xp = v_new_xp, level = v_level_to
    where character_id = p_char and skill_id = p_skill;
  end if;

  return jsonb_build_object(
    'level_from', v_level,
    'level_to', v_level_to,
    'xp', v_new_xp - v_xp,
    'xp_over_cap', v_offered - (v_new_xp - v_xp),
    'cap', v_cap);
end;
$$;

-- Applies the current limits to every skill of a character, after a path is chosen or changed.
-- Nothing is lost: a skill's experience is always xp + archived_xp; xp is what the current limit
-- allows and archived_xp keeps the rest. Returns the skills whose level changed.
create function game_private.apply_mastery(p_char uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_changes jsonb := '[]'::jsonb;
  v_cap int;
  v_total bigint;
  v_xp bigint;
  v_level int;
  r record;
begin
  for r in
    select cs.skill_id, cs.level, cs.xp, cs.archived_xp
    from public.character_skills cs
    join public.skills s on s.id = cs.skill_id
    where cs.character_id = p_char
    order by s.sort_order, s.id
    for update of cs
  loop
    v_cap := game_private.skill_cap(p_char, r.skill_id);
    v_total := r.xp + r.archived_xp;
    v_xp := least(v_total, coalesce(game_private.xp_for_level(v_cap), v_total));
    v_level := game_private.level_for_xp(v_xp, v_cap);
    if v_xp <> r.xp or v_level <> r.level then
      update public.character_skills
      set xp = v_xp, archived_xp = v_total - v_xp, level = v_level
      where character_id = p_char and skill_id = r.skill_id;
      v_changes := v_changes || jsonb_build_object(
        'skill', r.skill_id, 'level_from', r.level, 'level_to', v_level,
        'xp', v_xp, 'archived_xp', v_total - v_xp);
    end if;
  end loop;
  return v_changes;
end;
$$;

-- Both paths must exist, be open to players, and differ.
create function game_private.check_paths(p_primary text, p_secondary text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_id text;
  v_playable boolean;
begin
  if p_primary is null or p_secondary is null then
    perform game_private.raise_error('PATH_REQUIRED');
  end if;
  foreach v_id in array array[p_primary, p_secondary] loop
    select playable into v_playable from public.paths where id = v_id;
    if v_playable is null then
      perform game_private.raise_error('UNKNOWN_PATH', v_id);
    end if;
    if not v_playable then
      perform game_private.raise_error('PATH_NOT_OPEN', v_id);
    end if;
  end loop;
  if p_primary = p_secondary then
    perform game_private.raise_error('SAME_PATHS');
  end if;
end;
$$;

-- Records the character's current paths in history: an event ('path.chosen' for a first choice,
-- 'path.changed' otherwise) and a character_paths row. Returns the event.
create function game_private.record_path_choice(p_char uuid, p_from_primary text, p_from_secondary text,
                                                p_reason text, p_skills jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_char public.characters;
  v_event uuid;
begin
  select * into v_char from public.characters where id = p_char;
  v_event := game_private.record_event(p_char,
    case when p_from_primary is null then 'path.chosen' else 'path.changed' end,
    jsonb_build_object(
      'primary', v_char.primary_path,
      'secondary', v_char.secondary_path,
      'from_primary', p_from_primary,
      'from_secondary', p_from_secondary,
      'reason', p_reason,
      'skills', coalesce(p_skills, '[]'::jsonb)));
  insert into public.character_paths (character_id, primary_path, secondary_path, reason, event_id)
  values (p_char, v_char.primary_path, v_char.secondary_path, p_reason, v_event);
  perform game_private.bump(p_char, 'paths_chosen', 1);
  return v_event;
end;
$$;

-- The condition language gains { "type": "path", "path": ..., "role": "primary" | "any" }.
create or replace function game_private.check_condition(p_char uuid, p_cond jsonb)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_type text := p_cond ->> 'type';
  v_sub jsonb;
begin
  if p_cond ? 'all' then
    for v_sub in select value from jsonb_array_elements(p_cond -> 'all') loop
      if not game_private.check_condition(p_char, v_sub) then
        return false;
      end if;
    end loop;
    return true;
  elsif p_cond ? 'any' then
    for v_sub in select value from jsonb_array_elements(p_cond -> 'any') loop
      if game_private.check_condition(p_char, v_sub) then
        return true;
      end if;
    end loop;
    return false;
  elsif v_type = 'skill_level' then
    return coalesce((select level from public.character_skills
                     where character_id = p_char and skill_id = p_cond ->> 'skill'), 0) >= (p_cond ->> 'gte')::int;
  elsif v_type = 'total_level' then
    return coalesce((select sum(level) from public.character_skills where character_id = p_char), 0)
           >= (p_cond ->> 'gte')::int;
  elsif v_type = 'counter' then
    return game_private.counter(p_char, p_cond ->> 'key') >= (p_cond ->> 'gte')::bigint;
  elsif v_type = 'achievement' then
    return exists (select 1 from public.character_achievements
                   where character_id = p_char and achievement_id = p_cond ->> 'id');
  elsif v_type = 'path' then
    -- The character follows the path: as primary profession, or with role 'any' as either.
    return exists (select 1 from public.characters c
                   where c.id = p_char
                     and (c.primary_path = p_cond ->> 'path'
                          or (coalesce(p_cond ->> 'role', 'primary') = 'any'
                              and c.secondary_path = p_cond ->> 'path')));
  end if;
  perform game_private.raise_error('BAD_CONDITION', p_cond::text);
  return false;
end;
$$;

-- The state now carries the character's paths and dynasty, and each skill's role, limit and
-- archived experience.
create or replace function game_private.state(p_char uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_char public.characters;
begin
  select * into v_char from public.characters where id = p_char;
  return jsonb_build_object(
    'server_now', now(),
    'content_version', game_private.config('content_version'),
    'world_id', game_private.config('world_id'),
    'character', jsonb_build_object(
      'id', v_char.id,
      'name', v_char.name,
      'portrait', v_char.portrait,
      'region_id', v_char.region_id,
      'created_at', v_char.created_at,
      'day', floor(extract(epoch from now() - v_char.created_at) / 86400)::int + 1,
      'chosen_words', v_char.chosen_words,
      'primary_path', v_char.primary_path,
      'secondary_path', v_char.secondary_path,
      'path_chosen_at', v_char.path_chosen_at,
      'path_free_until', v_char.path_chosen_at
        + make_interval(secs => (game_private.config('mastery') ->> 'free_change_seconds')::int),
      'dynasty_id', v_char.dynasty_id,
      'generation', v_char.generation
    ),
    'skills', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', cs.skill_id,
               'level', cs.level,
               'xp', cs.xp,
               'level_xp', (select x.xp_total from public.xp_levels x where x.level = cs.level),
               -- null at the skill's limit for this character
               'next_level_xp', (select x.xp_total from public.xp_levels x
                                 where x.level = cs.level + 1 and cs.level < sk.cap),
               'role', sk.role,
               'cap', sk.cap,
               'archived_xp', cs.archived_xp
             ) order by sk.sort_order), '[]'::jsonb)
      from public.character_skills cs
      join lateral (
        select s.sort_order,
               game_private.skill_role(p_char, s.id) as role,
               game_private.skill_cap(p_char, s.id) as cap
        from public.skills s
        where s.id = cs.skill_id
      ) sk on true
      where cs.character_id = p_char
    ),
    'inventory', (
      select coalesce(jsonb_object_agg(i.item_id, i.qty), '{}'::jsonb)
      from public.inventory i
      where i.character_id = p_char and i.qty > 0
    ),
    'tools', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', ii.id,
               'item_id', ii.item_id,
               'created_at', ii.created_at,
               'origin', ii.origin,
               'equipped', exists (select 1 from public.equipment e where e.instance_id = ii.id)
             ) order by ii.created_at, ii.id), '[]'::jsonb)
      from public.item_instances ii
      where ii.owner_id = p_char and ii.status = 'owned'
    ),
    'equipment', (
      select coalesce(jsonb_object_agg(e.slot, e.instance_id), '{}'::jsonb)
      from public.equipment e
      where e.character_id = p_char
    ),
    'activity', (
      select jsonb_build_object(
               'id', a.id,
               'action_id', a.action_id,
               'started_at', a.started_at,
               'ends_at', a.ends_at,
               'planned_count', a.planned_count,
               'snapshot', a.snapshot)
      from public.activities a
      where a.character_id = p_char and a.status = 'running'
    ),
    'contracts', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', c.id,
               'template_id', c.template_id,
               'posted_at', c.posted_at,
               'set_aside_at', c.posted_at
                 + make_interval(secs => (game_private.config('contract_set_aside_after_seconds'))::int)
             ) order by c.posted_at, c.id), '[]'::jsonb)
      from public.contracts c
      where c.character_id = p_char and c.status = 'open'
    ),
    'words', (
      select coalesce(jsonb_agg(jsonb_build_object('id', w.template_id, 'earned_at', w.earned_at)
             order by w.earned_at, w.template_id), '[]'::jsonb)
      from public.character_words w
      where w.character_id = p_char
    ),
    'achievements', (
      select coalesce(jsonb_agg(jsonb_build_object('id', a.achievement_id, 'unlocked_at', a.unlocked_at)
             order by a.unlocked_at, a.achievement_id), '[]'::jsonb)
      from public.character_achievements a
      where a.character_id = p_char
    ),
    'counters', (
      select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb)
      from public.character_counters k
      where k.character_id = p_char
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- API
-- ---------------------------------------------------------------------------

-- Characters are created with their paths.
drop function public.create_character(text, jsonb);

create function public.create_character(p_name text, p_portrait jsonb, p_primary_path text, p_secondary_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_options jsonb := game_private.config('portrait_options');
  v_portrait jsonb := '{}'::jsonb;
  v_region text := game_private.config('starting_region') #>> '{}';
  v_tx uuid := gen_random_uuid();
  v_char uuid;
  v_key text;
  v_value numeric;
  v_tool text;
  v_instance uuid;
  v_event uuid;
  v_dynasty uuid;
begin
  if v_uid is null then
    perform game_private.raise_error('NOT_SIGNED_IN');
  end if;

  -- Names: 2–20 characters; letters with single spaces, apostrophes or hyphens.
  -- (A full naming policy is an open GDD decision for when names become visible, App 0.3.)
  if char_length(v_name) < 2 or char_length(v_name) > 20
     or v_name ~ '[[:cntrl:][:digit:]]'
     or translate(v_name, '''’- ', '') ~ '[[:punct:]]'
     or v_name ~ '  ' then
    perform game_private.raise_error('BAD_NAME');
  end if;

  if jsonb_typeof(p_portrait) is distinct from 'object' then
    perform game_private.raise_error('BAD_PORTRAIT');
  end if;
  for v_key in select jsonb_object_keys(v_options) loop
    if jsonb_typeof(p_portrait -> v_key) is distinct from 'number' then
      perform game_private.raise_error('BAD_PORTRAIT', v_key);
    end if;
    v_value := (p_portrait ->> v_key)::numeric;
    if v_value <> floor(v_value) or v_value < 0 or v_value >= (v_options ->> v_key)::int then
      perform game_private.raise_error('BAD_PORTRAIT', v_key);
    end if;
    v_portrait := v_portrait || jsonb_build_object(v_key, v_value::int);
  end loop;

  -- "Every legacy begins with a choice": a primary profession and a secondary specialisation.
  perform game_private.check_paths(p_primary_path, p_secondary_path);

  -- A new character founds a dynasty (a successor will continue one, App 0.8).
  insert into public.dynasties (account_id) values (v_uid) returning id into v_dynasty;

  begin
    insert into public.characters (account_id, name, portrait, region_id,
                                   primary_path, secondary_path, path_chosen_at, dynasty_id)
    values (v_uid, v_name, v_portrait, v_region,
            p_primary_path, p_secondary_path, now(), v_dynasty)
    returning id into v_char;
  exception when unique_violation then
    perform game_private.raise_error('CHARACTER_EXISTS');
  end;

  insert into public.character_skills (character_id, skill_id)
  select v_char, s.id from public.skills s;

  -- "An ordinary traveller with a few coins, basic tools and no reputation."
  perform game_private.add_items(v_char, 'coin', (game_private.config('starting_coins'))::bigint, 'starter', null, v_tx);
  for v_tool in select jsonb_array_elements_text(game_private.config('starting_tools')) loop
    v_instance := game_private.create_instance(v_char, v_tool, jsonb_build_object('kind', 'starter'), 'starter', null, v_tx);
    insert into public.equipment (character_id, slot, instance_id)
    select v_char, i.tool_slot, v_instance from public.items i where i.id = v_tool;
  end loop;

  perform game_private.bump(v_char, 'arrived', 1);
  v_event := game_private.record_event(v_char, 'character.arrived',
    jsonb_build_object('name', v_name, 'region', v_region));
  perform game_private.evaluate_progress(v_char, v_event);
  v_event := game_private.record_path_choice(v_char, null, null, 'creation', '[]'::jsonb);
  perform game_private.evaluate_progress(v_char, v_event);
  perform game_private.refill_contracts(v_char);

  return game_private.state(v_char);
end;
$$;

-- Chooses or changes the character's paths:
--   * a character from before paths makes their first choice ('first_choice');
--   * within the free change window after the first choice, the paths may be changed
--     ('free_change'): experience above the new limits is archived, and comes back if the
--     limits rise again;
--   * after the window the path is set. A formal change of profession ("The Calling") and
--     succession come in later versions; character_paths already allows for both.
-- Choosing the paths the character already has changes nothing.
create function public.choose_path(p_primary_path text, p_secondary_path text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_char public.characters := game_private.my_character(true);
  v_reason text;
  v_skills jsonb;
  v_event uuid;
begin
  perform game_private.check_paths(p_primary_path, p_secondary_path);

  if v_char.primary_path is null then
    v_reason := 'first_choice';
  else
    if v_char.primary_path = p_primary_path and v_char.secondary_path = p_secondary_path then
      return game_private.state(v_char.id);
    end if;
    if now() >= v_char.path_chosen_at
                + make_interval(secs => (game_private.config('mastery') ->> 'free_change_seconds')::int) then
      perform game_private.raise_error('PATH_LOCKED');
    end if;
    if exists (select 1 from public.activities where character_id = v_char.id and status = 'running') then
      perform game_private.raise_error('ACTIVITY_RUNNING');
    end if;
    v_reason := 'free_change';
  end if;

  update public.characters
  set primary_path = p_primary_path,
      secondary_path = p_secondary_path,
      path_chosen_at = coalesce(path_chosen_at, now())
  where id = v_char.id;

  v_skills := game_private.apply_mastery(v_char.id);
  v_event := game_private.record_path_choice(v_char.id, v_char.primary_path, v_char.secondary_path,
                                             v_reason, v_skills);
  perform game_private.evaluate_progress(v_char.id, v_event);

  return game_private.state(v_char.id);
end;
$$;

-- Starting an activity now needs a path, and specialist work the right one.
create or replace function public.start_activity(p_action_id text, p_duration_seconds int default null, p_quantity int default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_char public.characters := game_private.my_character(true);
  v_action public.actions;
  v_level int;
  v_now timestamptz := now();
  v_id uuid := gen_random_uuid();
  v_tx uuid := gen_random_uuid();
  v_tool_instance uuid;
  v_tool public.items;
  v_factor numeric := 1;
  v_success numeric;
  v_quantity int;
  v_max int := (game_private.config('max_activity_seconds'))::int;
  v_role text;
  r record;
begin
  -- Characters from before paths choose one first (public.choose_path).
  if v_char.primary_path is null then
    perform game_private.raise_error('PATH_REQUIRED');
  end if;

  if exists (select 1 from public.activities where character_id = v_char.id and status = 'running') then
    perform game_private.raise_error('ACTIVITY_RUNNING');
  end if;

  select * into v_action from public.actions where id = p_action_id;
  if v_action.id is null then
    perform game_private.raise_error('UNKNOWN_ACTION', p_action_id);
  end if;
  if v_action.region_id <> v_char.region_id then
    perform game_private.raise_error('WRONG_REGION');
  end if;

  select level into v_level from public.character_skills
  where character_id = v_char.id and skill_id = v_action.skill_id;
  if v_level < v_action.level_req then
    perform game_private.raise_error('LEVEL_TOO_LOW', v_action.skill_id || ':' || v_action.level_req);
  end if;

  -- Specialist work needs the specialisation, not merely the level.
  if v_action.specialist is not null then
    v_role := game_private.skill_role(v_char.id, v_action.skill_id);
    if not (v_role = 'primary' or (v_action.specialist = 'any' and v_role = 'secondary')) then
      perform game_private.raise_error('SPECIALIST_ONLY', v_action.skill_id || ':' || v_action.specialist);
    end if;
  end if;

  if v_action.kind = 'gather' then
    if p_duration_seconds is null
       or not (game_private.config('activity_durations') @> to_jsonb(p_duration_seconds)) then
      perform game_private.raise_error('BAD_DURATION');
    end if;

    if v_action.tool_slot is not null then
      select e.instance_id into v_tool_instance from public.equipment e
      where e.character_id = v_char.id and e.slot = v_action.tool_slot;
      if v_tool_instance is null then
        perform game_private.raise_error('NO_TOOL', v_action.tool_slot);
      end if;
      select i.* into v_tool from public.items i
      join public.item_instances ii on ii.item_id = i.id
      where ii.id = v_tool_instance;
      v_factor := v_tool.time_factor;
    end if;

    v_success := least(v_action.success_max,
                       v_action.success_base + v_action.success_per_level * greatest(0, v_level - v_action.level_req));

    insert into public.activities (id, character_id, action_id, started_at, ends_at, snapshot, seed)
    values (
      v_id, v_char.id, v_action.id, v_now, v_now + make_interval(secs => p_duration_seconds),
      jsonb_build_object(
        'kind', 'gather',
        'level', v_level,
        'success', v_success,
        'attempt_seconds', v_action.seconds * v_factor,
        'duration_seconds', p_duration_seconds,
        'xp_per_success', v_action.xp,
        'tool_instance', v_tool_instance,
        'tool_item', v_tool.id,
        'time_factor', v_factor),
      game_private.new_seed());
  else
    v_quantity := coalesce(p_quantity, 0);
    if v_quantity < 1 then
      perform game_private.raise_error('BAD_QUANTITY');
    end if;
    if v_quantity * v_action.seconds > v_max then
      perform game_private.raise_error('TOO_LONG');
    end if;

    insert into public.activities (id, character_id, action_id, started_at, ends_at, planned_count, snapshot, seed)
    values (
      v_id, v_char.id, v_action.id, v_now, v_now + make_interval(secs => v_quantity * v_action.seconds), v_quantity,
      jsonb_build_object(
        'kind', 'craft',
        'level', v_level,
        'quantity', v_quantity,
        'seconds_per_craft', v_action.seconds,
        'xp_per_craft', v_action.xp),
      game_private.new_seed());

    -- Reserve the materials now; anything not used is returned on collection.
    for r in select item_id, qty from public.action_inputs where action_id = v_action.id order by item_id loop
      perform game_private.remove_items(v_char.id, r.item_id, r.qty * v_quantity, 'craft_reserve', v_id, v_tx);
      insert into public.activity_reservations (activity_id, item_id, qty)
      values (v_id, r.item_id, r.qty * v_quantity);
    end loop;
  end if;

  return game_private.state(v_char.id);
end;
$$;

-- Collecting an activity grants experience through grant_xp (up to the mastery limit).
create or replace function public.claim_activity(p_activity_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_char public.characters := game_private.my_character(true);
  v_act public.activities;
  v_action public.actions;
  v_skill public.skills;
  v_now timestamptz := now();
  v_end timestamptz;
  v_elapsed numeric;
  v_tx uuid := gen_random_uuid();
  v_snapshot jsonb;
  v_success double precision;
  v_attempts int := 0;
  v_successes int := 0;
  v_crafts int := 0;
  v_xp bigint := 0;
  v_gained jsonb := '{}'::jsonb;
  v_consumed jsonb := '{}'::jsonb;
  v_refunded jsonb := '{}'::jsonb;
  v_instances jsonb := '[]'::jsonb;
  v_finds jsonb := '[]'::jsonb;
  v_auto_equipped jsonb := '[]'::jsonb;
  -- drop tables
  v_main_items text[];
  v_main_cum int[];
  v_main_min int[];
  v_main_max int[];
  v_main_count int[];
  v_total_weight int := 0;
  v_bonus_items text[];
  v_bonus_chance double precision[];
  v_bonus_count int[];
  v_i int;
  v_j int;
  v_r double precision;
  v_pick int;
  v_qty int;
  v_per bigint;
  v_used bigint;
  v_back bigint;
  v_instance uuid;
  v_level_from int;
  v_level_to int;
  v_grant jsonb;
  v_xp_over_cap bigint;
  v_event uuid;
  v_progress jsonb;
  v_result jsonb;
  v_first boolean;
  r record;
begin
  select * into v_act from public.activities
  where id = p_activity_id and character_id = v_char.id
  for update;
  if v_act.id is null then
    perform game_private.raise_error('NOT_FOUND');
  end if;

  -- Exactly once: a repeated claim returns the stored result.
  if v_act.status = 'claimed' then
    return jsonb_build_object('result', v_act.result, 'state', game_private.state(v_char.id));
  end if;

  select * into v_action from public.actions where id = v_act.action_id;
  select * into v_skill from public.skills where id = v_action.skill_id;
  v_snapshot := v_act.snapshot;
  v_end := least(v_now, v_act.ends_at);
  v_elapsed := greatest(0, extract(epoch from v_end - v_act.started_at));

  if v_action.kind = 'gather' then
    v_attempts := floor(v_elapsed / (v_snapshot ->> 'attempt_seconds')::numeric)::int;
    v_success := (v_snapshot ->> 'success')::double precision;

    select array_agg(d.item_id order by d.item_id),
           array_agg(d.cum order by d.item_id),
           array_agg(d.qty_min order by d.item_id),
           array_agg(d.qty_max order by d.item_id)
      into v_main_items, v_main_cum, v_main_min, v_main_max
    from (select item_id, qty_min, qty_max, sum(weight) over (order by item_id)::int as cum
          from public.action_drops where action_id = v_action.id and mode = 'main') d;
    v_total_weight := coalesce(v_main_cum[array_length(v_main_cum, 1)], 0);
    v_main_count := array_fill(0, array[coalesce(array_length(v_main_items, 1), 0)]);

    select array_agg(item_id order by item_id), array_agg(chance::double precision order by item_id)
      into v_bonus_items, v_bonus_chance
    from public.action_drops where action_id = v_action.id and mode = 'bonus';
    v_bonus_count := array_fill(0, array[coalesce(array_length(v_bonus_items, 1), 0)]);

    for v_i in 1..v_attempts loop
      if game_private.roll(v_act.seed, v_i, 's') < v_success then
        v_successes := v_successes + 1;
        if v_total_weight > 0 then
          v_r := game_private.roll(v_act.seed, v_i, 'm') * v_total_weight;
          v_pick := 1;
          while v_r >= v_main_cum[v_pick] loop
            v_pick := v_pick + 1;
          end loop;
          v_qty := v_main_min[v_pick]
                   + floor(game_private.roll(v_act.seed, v_i, 'q') * (v_main_max[v_pick] - v_main_min[v_pick] + 1))::int;
          v_main_count[v_pick] := v_main_count[v_pick] + v_qty;
        end if;
        for v_j in 1..coalesce(array_length(v_bonus_items, 1), 0) loop
          if game_private.roll(v_act.seed, v_i, 'b' || v_j) < v_bonus_chance[v_j] then
            v_bonus_count[v_j] := v_bonus_count[v_j] + 1;
          end if;
        end loop;
      end if;
    end loop;

    for v_j in 1..coalesce(array_length(v_main_items, 1), 0) loop
      if v_main_count[v_j] > 0 then
        v_gained := v_gained || jsonb_build_object(v_main_items[v_j],
          coalesce((v_gained ->> v_main_items[v_j])::int, 0) + v_main_count[v_j]);
      end if;
    end loop;
    for v_j in 1..coalesce(array_length(v_bonus_items, 1), 0) loop
      if v_bonus_count[v_j] > 0 then
        v_gained := v_gained || jsonb_build_object(v_bonus_items[v_j],
          coalesce((v_gained ->> v_bonus_items[v_j])::int, 0) + v_bonus_count[v_j]);
      end if;
    end loop;

    for r in
      select g.key as item_id, g.value::bigint as qty, i.category, i.rarity
      from jsonb_each_text(v_gained) g
      join public.items i on i.id = g.key
      order by g.key
    loop
      v_first := game_private.counter(v_char.id, 'gathered:' || r.item_id) = 0;
      perform game_private.add_items(v_char.id, r.item_id, r.qty, 'gather', v_act.id, v_tx);
      perform game_private.bump(v_char.id, 'gathered:' || r.item_id, r.qty);
      perform game_private.bump(v_char.id, 'gathered_category:' || r.category, r.qty);
      perform game_private.bump(v_char.id, 'gathered_skill:' || v_action.skill_id, r.qty);
      -- Notable finds become part of the character's chronicle.
      if r.category = 'curio' or r.rarity in ('rare', 'epic', 'legendary', 'mythical', 'historical') then
        v_finds := v_finds || jsonb_build_object('item', r.item_id, 'qty', r.qty, 'first', v_first);
      end if;
    end loop;

    perform game_private.bump(v_char.id, 'attempts:' || v_action.skill_id, v_attempts);
    perform game_private.bump(v_char.id, 'successes:' || v_action.skill_id, v_successes);
    v_xp := v_successes::bigint * (v_snapshot ->> 'xp_per_success')::int;
  else
    v_crafts := least(v_act.planned_count,
                      floor(v_elapsed / (v_snapshot ->> 'seconds_per_craft')::numeric)::int);

    -- Settle the reserved materials: used ones are consumed, the rest go back.
    for r in
      select ar.item_id, ar.qty, ai.qty as per_craft
      from public.activity_reservations ar
      join public.action_inputs ai on ai.action_id = v_action.id and ai.item_id = ar.item_id
      where ar.activity_id = v_act.id
      order by ar.item_id
    loop
      v_used := r.per_craft * v_crafts;
      v_back := r.qty - v_used;
      v_consumed := v_consumed || jsonb_build_object(r.item_id, v_used);
      if v_back > 0 then
        perform game_private.add_items(v_char.id, r.item_id, v_back, 'craft_refund', v_act.id, v_tx);
        v_refunded := v_refunded || jsonb_build_object(r.item_id, v_back);
      end if;
    end loop;

    for r in
      select o.item_id, o.qty, i.stackable, i.category
      from public.action_outputs o
      join public.items i on i.id = o.item_id
      where o.action_id = v_action.id
      order by o.item_id
    loop
      v_per := r.qty::bigint * v_crafts;
      continue when v_per = 0;
      if r.stackable then
        perform game_private.add_items(v_char.id, r.item_id, v_per, 'craft_output', v_act.id, v_tx);
      else
        for v_i in 1..v_per loop
          v_instance := game_private.create_instance(v_char.id, r.item_id,
            jsonb_build_object('kind', 'crafted', 'by', v_char.id, 'by_name', v_char.name,
                               'activity', v_act.id, 'region', v_char.region_id),
            'craft_output', v_act.id, v_tx);
          v_instances := v_instances || jsonb_build_object('id', v_instance, 'item_id', r.item_id);
        end loop;
      end if;
      v_gained := v_gained || jsonb_build_object(r.item_id, v_per);
      perform game_private.bump(v_char.id, 'crafted:' || r.item_id, v_per);
      perform game_private.bump(v_char.id, 'crafted_category:' || r.category, v_per);
    end loop;

    v_xp := v_crafts::bigint * (v_snapshot ->> 'xp_per_craft')::int;
  end if;

  -- Experience and levels, up to the character's limit for this skill. What lies beyond the
  -- limit is not gained (xp_over_cap); only a primary profession goes all the way.
  v_grant := game_private.grant_xp(v_char.id, v_action.skill_id, v_xp);
  v_level_from := (v_grant ->> 'level_from')::int;
  v_level_to := (v_grant ->> 'level_to')::int;
  v_xp_over_cap := (v_grant ->> 'xp_over_cap')::bigint;
  v_xp := (v_grant ->> 'xp')::bigint;

  -- A newly forged tool that beats the equipped one is equipped straight away,
  -- if the character is skilled enough to use it.
  for r in
    select distinct on (i.tool_slot) (x.value ->> 'id')::uuid as instance_id, i.id as item_id, i.tool_slot, i.tool_tier
    from jsonb_array_elements(v_instances) x
    join public.items i on i.id = x.value ->> 'item_id'
    join public.character_skills cs on cs.character_id = v_char.id and cs.skill_id = i.use_skill
    where i.tool_slot is not null and cs.level >= i.use_level
    order by i.tool_slot, i.tool_tier desc
  loop
    if r.tool_tier > coalesce((select it.tool_tier from public.equipment e
                               join public.item_instances ii on ii.id = e.instance_id
                               join public.items it on it.id = ii.item_id
                               where e.character_id = v_char.id and e.slot = r.tool_slot), -1) then
      insert into public.equipment (character_id, slot, instance_id)
      values (v_char.id, r.tool_slot, r.instance_id)
      on conflict (character_id, slot) do update set instance_id = excluded.instance_id;
      v_auto_equipped := v_auto_equipped || jsonb_build_object('slot', r.tool_slot, 'item_id', r.item_id, 'instance_id', r.instance_id);
    end if;
  end loop;

  perform game_private.bump(v_char.id, 'activities:' || v_action.skill_id, 1);
  perform game_private.bump(v_char.id, 'activities_total', 1);

  -- History
  v_event := game_private.record_event(v_char.id, 'activity.completed', jsonb_build_object(
    'activity', v_act.id,
    'action', v_action.id,
    'skill', v_action.skill_id,
    'kind', v_action.kind,
    'started_at', v_act.started_at,
    'ended_at', v_end,
    'stopped_early', v_now < v_act.ends_at,
    'attempts', v_attempts,
    'successes', v_successes,
    'crafts', v_crafts,
    'planned_count', v_act.planned_count,
    'gained', v_gained,
    'consumed', v_consumed,
    'xp', v_xp,
    'xp_over_cap', v_xp_over_cap,
    'cap', (v_grant ->> 'cap')::int,
    'level_from', v_level_from,
    'level_to', v_level_to,
    'tool_item', v_snapshot ->> 'tool_item'));

  if v_level_to > v_level_from then
    perform game_private.record_event(v_char.id, 'skill.level_up', jsonb_build_object(
      'skill', v_action.skill_id, 'from', v_level_from, 'to', v_level_to, 'activity', v_act.id));
  end if;

  for r in select value as f from jsonb_array_elements(v_finds) loop
    perform game_private.record_event(v_char.id, 'item.found', jsonb_build_object(
      'item', r.f ->> 'item', 'qty', (r.f ->> 'qty')::int, 'first', (r.f ->> 'first')::boolean,
      'action', v_action.id, 'activity', v_act.id));
  end loop;

  for r in select value as x from jsonb_array_elements(v_instances) loop
    perform game_private.record_event(v_char.id, 'item.crafted', jsonb_build_object(
      'item', r.x ->> 'item_id', 'instance', r.x ->> 'id', 'action', v_action.id, 'activity', v_act.id));
  end loop;

  v_progress := game_private.evaluate_progress(v_char.id, v_event);

  v_result := jsonb_build_object(
    'activity_id', v_act.id,
    'action_id', v_action.id,
    'kind', v_action.kind,
    'skill', v_action.skill_id,
    'started_at', v_act.started_at,
    'ended_at', v_end,
    'stopped_early', v_now < v_act.ends_at,
    'attempts', v_attempts,
    'successes', v_successes,
    'crafts', v_crafts,
    'planned_count', v_act.planned_count,
    'gained', v_gained,
    'consumed', v_consumed,
    'refunded', v_refunded,
    'instances', v_instances,
    'auto_equipped', v_auto_equipped,
    'finds', v_finds,
    'xp', v_xp,
    'xp_over_cap', v_xp_over_cap,
    'cap', (v_grant ->> 'cap')::int,
    'level_from', v_level_from,
    'level_to', v_level_to,
    'achievements', v_progress -> 'achievements',
    'words', v_progress -> 'words',
    'event_id', v_event);

  update public.activities
  set status = 'claimed', claimed_at = v_now, result = v_result
  where id = v_act.id;

  return jsonb_build_object('result', v_result, 'state', game_private.state(v_char.id));
end;
$$;

-- Path choices appear in the chronicle.
create or replace function public.get_chronicle(p_before_seq bigint default null, p_limit int default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_char public.characters := game_private.my_character(false);
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', e.id, 'seq', e.seq, 'type', e.type, 'occurred_at', e.occurred_at,
             'facts', e.facts, 'role', e.role)
           order by e.seq desc), '[]'::jsonb)
    from (
      select ev.*, p.role
      from public.events ev
      join public.event_participants p on p.event_id = ev.id
      where p.character_id = v_char.id
        and ev.type in ('character.arrived', 'achievement.unlocked', 'words.earned',
                        'item.found', 'item.crafted', 'contract.fulfilled',
                        'path.chosen', 'path.changed')
        and (p_before_seq is null or ev.seq < p_before_seq)
      order by ev.seq desc
      limit least(greatest(coalesce(p_limit, 50), 1), 100)
    ) e
  );
end;
$$;
