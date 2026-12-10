-- The Guildhouse · App 0.1 · titles: rules
--
-- The server decides every title:
--   * a profession title is held from its milestone level until the next one, by the skill's
--     active level; only a primary profession holds titles above game_config 'titles'
--     .primary_only_above (60), and the mastery limits already stop general skills at 40 and
--     secondary specialisations at 60;
--   * game_private.evaluate_titles records each newly held title once (primary key), with a
--     'title.unlocked' event for the chronicle; several milestones crossed by one reward are all
--     recorded; starting titles (level 1) share the event that caused them;
--   * first-ever historical titles are claimed atomically, one character per world, and only in
--     a persistent world (game_config 'world_persistent').
-- Titles are evaluated inside evaluate_progress, before (and apart from) achievements and Earned
-- Words, so every action that can change them checks them.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Whether a skill in this role may hold a profession title at this level.
create function game_private.title_allowed(p_role text, p_min_level int)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_min_level <= coalesce((game_private.config('titles') ->> 'primary_only_above')::int, 60)
         or p_role = 'primary'
$$;

-- The profession titles a character holds now, from active levels and roles. Titles of
-- professions that can't be chosen yet, or that are switched off, are never held.
create function game_private.held_profession_titles(p_char uuid)
returns table (title_id text, skill_id text, path_id text, min_level int, active_level int, role text)
language sql
stable
set search_path = ''
as $$
  select t.id, cs.skill_id, t.path_id, t.min_level, cs.level, r.role
  from public.titles t
  join public.paths p on p.id = t.path_id and p.playable
  join public.character_skills cs on cs.character_id = p_char and cs.skill_id = p.skill_id
  cross join lateral (select game_private.skill_role(p_char, cs.skill_id) as role) r
  where t.category = 'profession'
    and t.enabled
    and t.min_level <= cs.level
    and game_private.title_allowed(r.role, t.min_level)
$$;

-- A skill's current profession title (null if it has none).
create function game_private.current_title(p_char uuid, p_skill text)
returns text
language sql
stable
set search_path = ''
as $$
  select h.title_id
  from game_private.held_profession_titles(p_char) h
  where h.skill_id = p_skill
  order by h.min_level desc
  limit 1
$$;

-- Records every title the character holds now but has never held before, and returns their ids.
create function game_private.evaluate_titles(p_char uuid, p_evidence uuid)
returns text[]
language plpgsql
set search_path = ''
as $$
declare
  v_new text[] := '{}';
  v_event uuid;
  v_world text := game_private.config('world_id') #>> '{}';
  r record;
begin
  -- Profession titles, lowest milestones first.
  for r in
    select h.title_id, h.skill_id, h.path_id, h.min_level, h.active_level, h.role, t.rarity
    from game_private.held_profession_titles(p_char) h
    join public.titles t on t.id = h.title_id
    where not exists (select 1 from public.character_titles ct
                      where ct.character_id = p_char and ct.title_id = h.title_id)
    order by h.min_level, t.sort_order, t.id
  loop
    if r.min_level <= 1 and p_evidence is not null then
      v_event := p_evidence;  -- a starting title: no entry of its own in the chronicle
    else
      v_event := game_private.record_event(p_char, 'title.unlocked', jsonb_build_object(
        'title', r.title_id, 'category', 'profession', 'path', r.path_id, 'skill', r.skill_id,
        'milestone', r.min_level, 'level', r.active_level, 'role', r.role, 'rarity', r.rarity,
        'evidence', p_evidence));
    end if;
    insert into public.character_titles (character_id, title_id, level, role, event_id, evidence_event_id)
    values (p_char, r.title_id, r.active_level, r.role, v_event, p_evidence);
    v_new := v_new || r.title_id;
  end loop;

  -- Historical titles that any character can earn.
  for r in
    select t.id, t.rarity, t.conditions
    from public.titles t
    where t.category = 'historical' and t.enabled and not t.world_first and t.conditions is not null
      and not exists (select 1 from public.character_titles ct
                      where ct.character_id = p_char and ct.title_id = t.id)
    order by t.sort_order, t.id
  loop
    continue when not game_private.check_condition(p_char, r.conditions);
    v_event := game_private.record_event(p_char, 'title.unlocked', jsonb_build_object(
      'title', r.id, 'category', 'historical', 'rarity', r.rarity, 'evidence', p_evidence));
    insert into public.character_titles (character_id, title_id, event_id, evidence_event_id)
    values (p_char, r.id, v_event, p_evidence);
    v_new := v_new || r.id;
  end loop;

  -- First-ever titles: one character per persistent world. If someone else claims it first,
  -- the unique key refuses and everything in the block (event included) is undone.
  if coalesce((game_private.config('world_persistent'))::boolean, false) then
    for r in
      select t.id, t.rarity, t.conditions
      from public.titles t
      where t.category = 'historical' and t.enabled and t.world_first and t.conditions is not null
        and not exists (select 1 from public.world_firsts w where w.world_id = v_world and w.title_id = t.id)
      order by t.sort_order, t.id
    loop
      continue when not game_private.check_condition(p_char, r.conditions);
      begin
        v_event := game_private.record_event(p_char, 'title.unlocked', jsonb_build_object(
          'title', r.id, 'category', 'historical', 'world_first', true, 'world', v_world,
          'rarity', r.rarity, 'evidence', p_evidence));
        insert into public.world_firsts (world_id, title_id, character_id, event_id)
        values (v_world, r.id, p_char, v_event);
        insert into public.character_titles (character_id, title_id, event_id, evidence_event_id)
        values (p_char, r.id, v_event, p_evidence);
        v_new := v_new || r.id;
      exception when unique_violation then
        null;
      end;
    end loop;
  end if;

  return v_new;
end;
$$;

-- Titles are evaluated with every check of progress, before achievements and Earned Words.
-- Retired achievements are no longer awarded.
create or replace function game_private.evaluate_progress(p_char uuid, p_evidence uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_new_achievements text[] := '{}';
  v_new_words text[] := '{}';
  v_new_titles text[];
  v_changed boolean := true;
  v_pass int := 0;
  v_event uuid;
  r record;
begin
  -- Titles first, judged on their own rules (separately from achievements and Earned Words).
  v_new_titles := game_private.evaluate_titles(p_char, p_evidence);

  -- Achievements can depend on other achievements, so repeat until stable.
  while v_changed and v_pass < 5 loop
    v_changed := false;
    v_pass := v_pass + 1;
    for r in
      select a.id, a.category, a.rarity, a.conditions
      from public.achievements a
      where not a.retired
        and not exists (select 1 from public.character_achievements ca
                        where ca.character_id = p_char and ca.achievement_id = a.id)
      order by a.sort_order, a.id
    loop
      if game_private.check_condition(p_char, r.conditions) then
        v_event := game_private.record_event(p_char, 'achievement.unlocked',
          jsonb_build_object('achievement', r.id, 'category', r.category, 'rarity', r.rarity, 'evidence', p_evidence));
        insert into public.character_achievements (character_id, achievement_id, event_id, evidence_event_id)
        values (p_char, r.id, v_event, p_evidence);
        v_new_achievements := v_new_achievements || r.id;
        v_changed := true;
      end if;
    end loop;
  end loop;

  for r in
    select w.id, w.tone, w.rarity, w.conditions
    from public.word_templates w
    where not exists (select 1 from public.character_words cw
                      where cw.character_id = p_char and cw.template_id = w.id)
    order by w.sort_order, w.id
  loop
    if game_private.check_condition(p_char, r.conditions) then
      v_event := game_private.record_event(p_char, 'words.earned',
        jsonb_build_object('words', r.id, 'tone', r.tone, 'rarity', r.rarity, 'evidence', p_evidence));
      insert into public.character_words (character_id, template_id, event_id)
      values (p_char, r.id, v_event);
      v_new_words := v_new_words || r.id;
    end if;
  end loop;

  return jsonb_build_object('achievements', to_jsonb(v_new_achievements), 'words', to_jsonb(v_new_words),
                            'titles', to_jsonb(v_new_titles));
end;
$$;

-- The state adds the active profession rank, each skill's current title and every title earned.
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
      'generation', v_char.generation,
      -- The active profession rank: the primary profession's current title.
      'title', (select game_private.current_title(p_char, p.skill_id)
                from public.paths p where p.id = v_char.primary_path),
      'titles_hidden', v_char.titles_hidden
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
               'archived_xp', cs.archived_xp,
               -- The current title, from the active level (null for none)
               'title', game_private.current_title(p_char, cs.skill_id)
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
    ),
    -- Every title the character has ever earned (kept after a profession change)
    'titles', (
      select coalesce(jsonb_agg(jsonb_build_object('id', ct.title_id, 'unlocked_at', ct.unlocked_at, 'level', ct.level)
             order by ct.unlocked_at, ct.title_id), '[]'::jsonb)
      from public.character_titles ct
      where ct.character_id = p_char
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- API
-- ---------------------------------------------------------------------------

-- Hides (or shows again) the character's titles to other players.
create function public.set_titles_hidden(p_hidden boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_char public.characters := game_private.my_character(true);
begin
  update public.characters set titles_hidden = coalesce(p_hidden, false) where id = v_char.id;
  return game_private.state(v_char.id);
end;
$$;

-- The collect result lists the titles it unlocked.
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
    'titles', v_progress -> 'titles',
    'event_id', v_event);

  update public.activities
  set status = 'claimed', claimed_at = v_now, result = v_result
  where id = v_act.id;

  return jsonb_build_object('result', v_result, 'state', game_private.state(v_char.id));
end;
$$;

-- New titles appear in the chronicle.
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
                        'path.chosen', 'path.changed', 'title.unlocked')
        and (p_before_seq is null or ev.seq < p_before_seq)
      order by ev.seq desc
      limit least(greatest(coalesce(p_limit, 50), 1), 100)
    ) e
  );
end;
$$;
