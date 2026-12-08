-- The Guildhouse · App 0.1 · game rules
--
-- All game logic runs here, inside Postgres, so it is authoritative:
--   * time comes from the server clock (now()), never from the phone;
--   * every mutation locks the character row, so two taps can't race;
--   * collecting an activity is idempotent: a repeat returns the stored result;
--   * every item movement is written to the ledger in the same transaction.
--
-- Public functions (the API) are SECURITY DEFINER and check auth.uid().
-- Helpers live in game_private, which clients cannot reach.
-- Errors are raised with SQLSTATE P0001 and a CODE as the message; the app
-- translates the code (src/i18n, "errors").

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create function game_private.raise_error(p_code text, p_detail text default null)
returns void
language plpgsql
as $$
begin
  raise exception using errcode = 'P0001', message = p_code, detail = coalesce(p_detail, '');
end;
$$;

create function game_private.config(p_key text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select value from public.game_config where key = p_key
$$;

-- Deterministic roll in [0, 1) from a seed, an index and a salt. An
-- activity's outcome is fixed by its seed, which makes results reproducible
-- and testable.
create function game_private.roll(p_seed bigint, p_n int, p_salt text)
returns double precision
language sql
immutable
parallel safe
set search_path = ''
as $$
  select ('x' || substr(md5(p_seed::text || ':' || p_n::text || ':' || p_salt), 1, 13))::bit(52)::bigint::double precision
         / 4503599627370496.0
$$;

create function game_private.new_seed()
returns bigint
language sql
volatile
set search_path = ''
as $$
  select ('x' || substr(md5(gen_random_uuid()::text), 1, 15))::bit(60)::bigint
$$;

create function game_private.level_for_xp(p_xp bigint, p_max int)
returns int
language sql
stable
set search_path = ''
as $$
  select coalesce(max(level), 1) from public.xp_levels where xp_total <= p_xp and level <= p_max
$$;

create function game_private.my_character(p_lock boolean default false)
returns public.characters
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_char public.characters;
begin
  if v_uid is null then
    perform game_private.raise_error('NOT_SIGNED_IN');
  end if;
  if p_lock then
    select * into v_char from public.characters
    where account_id = v_uid and life_status = 'alive'
    for update;
  else
    select * into v_char from public.characters
    where account_id = v_uid and life_status = 'alive';
  end if;
  if v_char.id is null then
    perform game_private.raise_error('NO_CHARACTER');
  end if;
  return v_char;
end;
$$;

create function game_private.add_items(p_char uuid, p_item text, p_qty bigint, p_reason text, p_ref uuid, p_tx uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_qty <= 0 then
    return;
  end if;
  if not (select stackable from public.items where id = p_item) then
    perform game_private.raise_error('NOT_STACKABLE', p_item);
  end if;
  insert into public.inventory (character_id, item_id, qty)
  values (p_char, p_item, p_qty)
  on conflict (character_id, item_id) do update set qty = public.inventory.qty + excluded.qty;
  insert into public.ledger (tx_id, character_id, item_id, delta, reason, ref_id)
  values (p_tx, p_char, p_item, p_qty, p_reason, p_ref);
end;
$$;

create function game_private.remove_items(p_char uuid, p_item text, p_qty bigint, p_reason text, p_ref uuid, p_tx uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_have bigint;
begin
  if p_qty <= 0 then
    return;
  end if;
  select qty into v_have from public.inventory
  where character_id = p_char and item_id = p_item
  for update;
  if coalesce(v_have, 0) < p_qty then
    perform game_private.raise_error('NOT_ENOUGH_ITEMS', p_item);
  end if;
  update public.inventory set qty = qty - p_qty
  where character_id = p_char and item_id = p_item;
  insert into public.ledger (tx_id, character_id, item_id, delta, reason, ref_id)
  values (p_tx, p_char, p_item, -p_qty, p_reason, p_ref);
end;
$$;

create function game_private.create_instance(p_char uuid, p_item text, p_origin jsonb, p_reason text, p_ref uuid, p_tx uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.item_instances (item_id, owner_id, origin)
  values (p_item, p_char, p_origin)
  returning id into v_id;
  insert into public.ledger (tx_id, character_id, item_id, delta, instance_id, reason, ref_id)
  values (p_tx, p_char, p_item, 1, v_id, p_reason, p_ref);
  return v_id;
end;
$$;

create function game_private.counter(p_char uuid, p_key text)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce((select value from public.character_counters where character_id = p_char and key = p_key), 0)
$$;

create function game_private.bump(p_char uuid, p_key text, p_delta bigint)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_delta = 0 then
    return;
  end if;
  insert into public.character_counters (character_id, key, value)
  values (p_char, p_key, p_delta)
  on conflict (character_id, key) do update set value = public.character_counters.value + excluded.value;
end;
$$;

create function game_private.record_event(p_char uuid, p_type text, p_facts jsonb, p_role text default 'self')
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.events (world_id, type, region_id, facts)
  select game_private.config('world_id') #>> '{}', p_type, c.region_id, p_facts
  from public.characters c
  where c.id = p_char
  returning id into v_id;
  insert into public.event_participants (event_id, character_id, role)
  values (v_id, p_char, p_role);
  return v_id;
end;
$$;

-- The condition language shared by achievements and Earned Words.
create function game_private.check_condition(p_char uuid, p_cond jsonb)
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
  end if;
  perform game_private.raise_error('BAD_CONDITION', p_cond::text);
  return false;
end;
$$;

-- Unlocks every achievement and Earned Words line whose conditions now hold.
-- `p_evidence` is the event that caused the check; it is stored as proof.
create function game_private.evaluate_progress(p_char uuid, p_evidence uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_new_achievements text[] := '{}';
  v_new_words text[] := '{}';
  v_changed boolean := true;
  v_pass int := 0;
  v_event uuid;
  r record;
begin
  -- Achievements can depend on other achievements, so repeat until stable.
  while v_changed and v_pass < 5 loop
    v_changed := false;
    v_pass := v_pass + 1;
    for r in
      select a.id, a.category, a.rarity, a.conditions
      from public.achievements a
      where not exists (select 1 from public.character_achievements ca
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

  return jsonb_build_object('achievements', to_jsonb(v_new_achievements), 'words', to_jsonb(v_new_words));
end;
$$;

-- Keeps the village contract board full with requests the character can meet.
create function game_private.refill_contracts(p_char uuid, p_exclude text default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_slots int := (game_private.config('contract_slots'))::int;
  v_open int;
  v_pick text;
begin
  select count(*) into v_open from public.contracts where character_id = p_char and status = 'open';
  while v_open < v_slots loop
    v_pick := null;
    select t.id into v_pick
    from public.contract_templates t
    where coalesce((select s.level from public.character_skills s
                    where s.character_id = p_char and s.skill_id = t.skill_id), 1) >= t.min_level
      and t.id is distinct from p_exclude
      and not exists (select 1 from public.contracts c
                      where c.character_id = p_char and c.status = 'open' and c.template_id = t.id)
    -- weighted random choice
    order by -ln(1.0 - random()) / t.weight
    limit 1;
    exit when v_pick is null;
    insert into public.contracts (character_id, template_id) values (p_char, v_pick);
    v_open := v_open + 1;
  end loop;
end;
$$;

-- The whole state of one character, as the app needs it.
create function game_private.state(p_char uuid)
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
      'chosen_words', v_char.chosen_words
    ),
    'skills', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', cs.skill_id,
               'level', cs.level,
               'xp', cs.xp,
               'level_xp', (select x.xp_total from public.xp_levels x where x.level = cs.level),
               'next_level_xp', (select x.xp_total from public.xp_levels x
                                 where x.level = cs.level + 1 and cs.level < sk.max_level)
             ) order by sk.sort_order), '[]'::jsonb)
      from public.character_skills cs
      join public.skills sk on sk.id = cs.skill_id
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

create function public.get_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_char uuid;
begin
  if v_uid is null then
    perform game_private.raise_error('NOT_SIGNED_IN');
  end if;
  select id into v_char from public.characters where account_id = v_uid and life_status = 'alive';
  if v_char is null then
    return jsonb_build_object(
      'server_now', now(),
      'content_version', game_private.config('content_version'),
      'world_id', game_private.config('world_id'),
      'character', null);
  end if;
  return game_private.state(v_char);
end;
$$;

create function public.create_character(p_name text, p_portrait jsonb)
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

  begin
    insert into public.characters (account_id, name, portrait, region_id)
    values (v_uid, v_name, v_portrait, v_region)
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
  perform game_private.refill_contracts(v_char);

  return game_private.state(v_char);
end;
$$;

-- Starts a timed activity. Gathering takes a duration from the allowed list;
-- crafting takes a quantity and reserves the materials up front.
create function public.start_activity(p_action_id text, p_duration_seconds int default null, p_quantity int default null)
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
  r record;
begin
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

-- Collects an activity: works out what happened from server time, applies
-- it once, and records it in history. Collecting before the end stops the
-- activity early and pays out only the completed part.
create function public.claim_activity(p_activity_id uuid)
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
  v_old_xp bigint;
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

  -- Experience and levels
  select level, xp into v_level_from, v_old_xp from public.character_skills
  where character_id = v_char.id and skill_id = v_action.skill_id
  for update;
  v_level_to := game_private.level_for_xp(v_old_xp + v_xp, v_skill.max_level);
  update public.character_skills set xp = v_old_xp + v_xp, level = v_level_to
  where character_id = v_char.id and skill_id = v_action.skill_id;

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

create function public.equip_tool(p_instance_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_char public.characters := game_private.my_character(true);
  v_item public.items;
begin
  select i.* into v_item
  from public.item_instances ii
  join public.items i on i.id = ii.item_id
  where ii.id = p_instance_id and ii.owner_id = v_char.id and ii.status = 'owned';
  if v_item.id is null then
    perform game_private.raise_error('NOT_FOUND');
  end if;
  if v_item.tool_slot is null then
    perform game_private.raise_error('NOT_A_TOOL');
  end if;
  if (select level from public.character_skills
      where character_id = v_char.id and skill_id = v_item.use_skill) < v_item.use_level then
    perform game_private.raise_error('LEVEL_TOO_LOW', v_item.use_skill || ':' || v_item.use_level);
  end if;

  insert into public.equipment (character_id, slot, instance_id)
  values (v_char.id, v_item.tool_slot, p_instance_id)
  on conflict (character_id, slot) do update set instance_id = excluded.instance_id;

  return game_private.state(v_char.id);
end;
$$;

create function public.fulfil_contract(p_contract_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_char public.characters := game_private.my_character(true);
  v_contract public.contracts;
  v_template public.contract_templates;
  v_tx uuid := gen_random_uuid();
  v_event uuid;
  v_progress jsonb;
  v_result jsonb;
begin
  select * into v_contract from public.contracts
  where id = p_contract_id and character_id = v_char.id
  for update;
  if v_contract.id is null then
    perform game_private.raise_error('NOT_FOUND');
  end if;
  if v_contract.status = 'fulfilled' then
    return jsonb_build_object('result', v_contract.result, 'state', game_private.state(v_char.id));
  end if;
  if v_contract.status <> 'open' then
    perform game_private.raise_error('CONTRACT_CLOSED');
  end if;

  select * into v_template from public.contract_templates where id = v_contract.template_id;

  perform game_private.remove_items(v_char.id, v_template.item_id, v_template.qty, 'contract_deliver', v_contract.id, v_tx);
  perform game_private.add_items(v_char.id, 'coin', v_template.reward_coins, 'contract_reward', v_contract.id, v_tx);
  perform game_private.bump(v_char.id, 'contracts_fulfilled', 1);
  perform game_private.bump(v_char.id, 'contracts:' || v_template.id, 1);
  perform game_private.bump(v_char.id, 'contracts_giver:' || v_template.giver, 1);

  v_event := game_private.record_event(v_char.id, 'contract.fulfilled', jsonb_build_object(
    'contract', v_template.id, 'giver', v_template.giver, 'item', v_template.item_id,
    'qty', v_template.qty, 'reward_coins', v_template.reward_coins));
  v_progress := game_private.evaluate_progress(v_char.id, v_event);

  v_result := jsonb_build_object(
    'contract_id', v_contract.id,
    'template_id', v_template.id,
    'delivered', jsonb_build_object(v_template.item_id, v_template.qty),
    'reward_coins', v_template.reward_coins,
    'achievements', v_progress -> 'achievements',
    'words', v_progress -> 'words',
    'event_id', v_event);

  update public.contracts
  set status = 'fulfilled', closed_at = now(), result = v_result
  where id = v_contract.id;

  perform game_private.refill_contracts(v_char.id);

  return jsonb_build_object('result', v_result, 'state', game_private.state(v_char.id));
end;
$$;

-- A request that has been on the board for a while can be set aside for a new one.
create function public.set_aside_contract(p_contract_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_char public.characters := game_private.my_character(true);
  v_contract public.contracts;
begin
  select * into v_contract from public.contracts
  where id = p_contract_id and character_id = v_char.id
  for update;
  if v_contract.id is null then
    perform game_private.raise_error('NOT_FOUND');
  end if;
  if v_contract.status <> 'open' then
    perform game_private.raise_error('CONTRACT_CLOSED');
  end if;
  if v_contract.posted_at + make_interval(secs => (game_private.config('contract_set_aside_after_seconds'))::int) > now() then
    perform game_private.raise_error('TOO_SOON');
  end if;

  update public.contracts set status = 'set_aside', closed_at = now() where id = v_contract.id;
  perform game_private.refill_contracts(v_char.id, v_contract.template_id);

  return game_private.state(v_char.id);
end;
$$;

-- Chooses which earned line the character shows (null clears it).
create function public.choose_words(p_template_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_char public.characters := game_private.my_character(true);
begin
  if p_template_id is not null and not exists (
    select 1 from public.character_words where character_id = v_char.id and template_id = p_template_id
  ) then
    perform game_private.raise_error('WORDS_NOT_EARNED');
  end if;
  update public.characters set chosen_words = p_template_id where id = v_char.id;
  return game_private.state(v_char.id);
end;
$$;

-- The character's personal chronicle, newest first. Pass the smallest `seq`
-- you have as p_before_seq to load older entries.
create function public.get_chronicle(p_before_seq bigint default null, p_limit int default 50)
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
                        'item.found', 'item.crafted', 'contract.fulfilled')
        and (p_before_seq is null or ev.seq < p_before_seq)
      order by ev.seq desc
      limit least(greatest(coalesce(p_limit, 50), 1), 100)
    ) e
  );
end;
$$;
