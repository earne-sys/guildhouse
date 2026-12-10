import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/content/config';
import { levelForXp, XP_TABLE } from '../../src/content/xp';
import {
  createDatabase,
  elapse,
  expectError,
  expectLedgerBalanced,
  give,
  type Json,
  newPlayer,
  newUser,
  PORTRAIT,
  rpc,
  setLevel,
} from './helpers';

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});

/** Sets a skill's experience directly (and the level that goes with it, ignoring limits). */
async function setXp(charId: string, skill: string, xp: number) {
  await db.query(`update public.character_skills set xp = $3, level = $4 where character_id = $1 and skill_id = $2`, [
    charId,
    skill,
    xp,
    levelForXp(xp),
  ]);
}

const skillOf = (state: Json, id: string) => state.skills.find((s: Json) => s.id === id);

/** Runs a gathering action for `seconds` and collects it. */
async function gather(uid: string, actionId: string, seconds = 3600) {
  const started = await rpc(db, uid, 'start_activity', { p_action_id: actionId, p_duration_seconds: seconds });
  await elapse(db, started.activity.id, seconds);
  return rpc(db, uid, 'claim_activity', { p_activity_id: started.activity.id });
}

/** Turns a character into one from before paths: no path, no limits. */
async function makeLegacy(charId: string) {
  await db.query(`update public.characters set primary_path = null, secondary_path = null, path_chosen_at = null where id = $1`, [
    charId,
  ]);
}

describe('choosing a path at creation', () => {
  it('records the paths and gives every skill its role and limit', async () => {
    const p = await newPlayer(db, 'Hilde', { primary: 'blacksmith', secondary: 'miner' });
    const c = p.state.character;
    expect(c.primary_path).toBe('blacksmith');
    expect(c.secondary_path).toBe('miner');
    expect(Date.parse(c.path_free_until) - Date.parse(c.path_chosen_at)).toBe(CONFIG.mastery.freeChangeSeconds * 1000);
    expect(c.generation).toBe(1);

    const roles = Object.fromEntries(p.state.skills.map((s: Json) => [s.id, [s.role, s.cap]]));
    expect(roles).toEqual({
      smithing: ['primary', 99],
      mining: ['secondary', 60],
      woodcutting: ['general', 40],
      fishing: ['general', 40],
      herbalism: ['general', 40],
      exploration: ['general', 40],
    });
    expect(p.state.skills.every((s: Json) => s.level === 1 && s.xp === 0 && s.archived_xp === 0)).toBe(true);

    const dynasty = await db.query<{ account_id: string }>('select account_id from public.dynasties where id = $1', [c.dynasty_id]);
    expect(dynasty.rows[0]!.account_id).toBe(p.uid);
    const history = await db.query<{ reason: string; primary_path: string }>(
      'select reason, primary_path from public.character_paths where character_id = $1',
      [p.charId],
    );
    expect(history.rows).toEqual([{ reason: 'creation', primary_path: 'blacksmith' }]);
    const chronicle = await rpc(db, p.uid, 'get_chronicle', { p_limit: 100 });
    const chosen = chronicle.find((e: Json) => e.type === 'path.chosen');
    expect(chosen.facts).toMatchObject({ primary: 'blacksmith', secondary: 'miner', reason: 'creation' });
  });

  it('refuses missing, unknown, unopened or identical paths', async () => {
    const uid = await newUser(db);
    const create = (primary: string | null, secondary: string | null) =>
      rpc(db, uid, 'create_character', { p_name: 'Brann', p_portrait: PORTRAIT, p_primary_path: primary, p_secondary_path: secondary });
    await expectError(create(null, 'miner'), 'PATH_REQUIRED');
    await expectError(create('pirate', 'miner'), 'UNKNOWN_PATH');
    await expectError(create('warrior', 'miner'), 'PATH_NOT_OPEN');
    await expectError(create('miner', 'merchant'), 'PATH_NOT_OPEN');
    await expectError(create('miner', 'miner'), 'SAME_PATHS');
    expect((await rpc(db, uid, 'get_state')).character).toBeNull();
    const dynasties = await db.query('select 1 from public.dynasties where account_id = $1', [uid]);
    expect(dynasties.rows).toHaveLength(0);
  });
});

describe('mastery limits', () => {
  it('stops a general skill at its limit; the rest is not gained', async () => {
    const p = await newPlayer(db, 'Rowan', { primary: 'blacksmith', secondary: 'miner' });
    await setXp(p.charId, 'fishing', XP_TABLE[40]! - 5);
    const { result, state } = await gather(p.uid, 'fish_perch');
    expect(result.successes).toBeGreaterThan(0);
    expect(result.xp).toBe(5);
    expect(result.xp + result.xp_over_cap).toBe(result.successes * 8);
    expect(result.cap).toBe(40);
    expect([result.level_from, result.level_to]).toEqual([39, 40]);
    const fishing = skillOf(state, 'fishing');
    expect([fishing.level, fishing.xp, fishing.next_level_xp]).toEqual([40, XP_TABLE[40], null]);

    // At the limit: still finds things, gains nothing, no level-up.
    const again = await gather(p.uid, 'fish_perch');
    expect(again.result.xp).toBe(0);
    expect(again.result.xp_over_cap).toBeGreaterThan(0);
    expect(Object.keys(again.result.gained).length).toBeGreaterThan(0);
    expect(again.result.level_to).toBe(40);
    await expectLedgerBalanced(db, p.charId);
  });

  it('lets a secondary specialisation reach 60 and a primary profession go further', async () => {
    const p = await newPlayer(db, 'Edda', { primary: 'miner', secondary: 'woodcutter' });
    await setXp(p.charId, 'woodcutting', XP_TABLE[60]! - 5);
    await setXp(p.charId, 'mining', XP_TABLE[60]! - 5);

    const wood = await gather(p.uid, 'chop_birch');
    expect([wood.result.level_to, wood.result.xp, wood.result.cap]).toEqual([60, 5, 60]);

    const ore = await gather(p.uid, 'mine_stone');
    expect(ore.result.xp_over_cap).toBe(0);
    expect(ore.result.xp).toBe(ore.result.successes * 7);
    expect(ore.result.level_to).toBe(60);
    expect(skillOf(ore.state, 'mining').next_level_xp).toBe(XP_TABLE[61]);
  });

  it('never lets a skill be written above its limit', async () => {
    const p = await newPlayer(db, 'Mira', { primary: 'herbalist', secondary: 'explorer' });
    await expect(setLevel(db, p.charId, 'smithing', 41)).rejects.toThrow(/OVER_CAP/);
    await expect(setLevel(db, p.charId, 'exploration', 61)).rejects.toThrow(/OVER_CAP/);
    await setLevel(db, p.charId, 'herbalism', 99);
  });
});

describe('specialist work', () => {
  it('needs the specialisation, not merely the level', async () => {
    const smith = await newPlayer(db, 'Garrick', { primary: 'blacksmith', secondary: 'miner' });
    await setLevel(db, smith.charId, 'woodcutting', 30);
    await expectError(
      rpc(db, smith.uid, 'start_activity', { p_action_id: 'chop_old_growth', p_duration_seconds: 900 }),
      'SPECIALIST_ONLY',
    );

    // 'any': a secondary specialisation will do.
    await setLevel(db, smith.charId, 'mining', 15);
    const vein = await rpc(db, smith.uid, 'start_activity', { p_action_id: 'mine_deep_vein', p_duration_seconds: 900 });
    expect(vein.activity.action_id).toBe('mine_deep_vein');
    await rpc(db, smith.uid, 'claim_activity', { p_activity_id: vein.activity.id });

    // 'primary': only the profession itself.
    await setLevel(db, smith.charId, 'smithing', 30);
    await give(db, smith.charId, 'steel_bar', 2);
    await give(db, smith.charId, 'oak_log', 2);
    const rod = await rpc(db, smith.uid, 'start_activity', { p_action_id: 'forge_fine_rod', p_quantity: 1 });
    await elapse(db, rod.activity.id, 480);
    const forged = await rpc(db, smith.uid, 'claim_activity', { p_activity_id: rod.activity.id });
    expect(forged.result.instances.map((i: Json) => i.item_id)).toEqual(['fine_rod']);
    expect(forged.state.achievements.map((a: Json) => a.id)).toContain('first_fine_tool');
    expect(forged.state.words.map((w: Json) => w.id)).toContain('struck_right');

    const miner = await newPlayer(db, 'Wenna', { primary: 'miner', secondary: 'blacksmith' });
    await setLevel(db, miner.charId, 'smithing', 30);
    await give(db, miner.charId, 'steel_bar', 2);
    await give(db, miner.charId, 'oak_log', 2);
    await expectError(rpc(db, miner.uid, 'start_activity', { p_action_id: 'forge_fine_rod', p_quantity: 1 }), 'SPECIALIST_ONLY');
    // ...and nothing was reserved.
    expect((await rpc(db, miner.uid, 'get_state')).inventory.steel_bar).toBe(2);
    await expectLedgerBalanced(db, miner.charId);
  });

  it('lets any skill earn titles up to its limit, but keeps profession words for the profession', async () => {
    const smith = await newPlayer(db, 'Bram', { primary: 'blacksmith', secondary: 'fisherman' });
    const miner = await newPlayer(db, 'Ysolde', { primary: 'miner', secondary: 'blacksmith' });
    for (const p of [smith, miner]) await setLevel(db, p.charId, 'smithing', 20);

    const a = (await gather(smith.uid, 'chop_birch', 900)).state;
    expect(a.titles.map((x: Json) => x.id)).toEqual(expect.arrayContaining(['blacksmith_10', 'blacksmith_20']));
    expect(a.character.title).toBe('blacksmith_20');
    expect(a.words.map((w: Json) => w.id)).toEqual(expect.arrayContaining(['anvil_patience', 'iron_and_time']));
    // The first rank ladder is retired: never awarded again.
    expect(a.achievements.map((x: Json) => x.id).filter((id: string) => id.startsWith('path_'))).toEqual([]);

    const b = (await gather(miner.uid, 'chop_birch', 900)).state;
    expect(b.titles.map((x: Json) => x.id)).toEqual(expect.arrayContaining(['blacksmith_10', 'blacksmith_20']));
    expect(skillOf(b, 'smithing').title).toBe('blacksmith_20');
    expect(b.character.title).toBe('miner_1');
    expect(b.words.map((w: Json) => w.id)).not.toContain('anvil_patience');
  });
});

describe('choosing or changing a path later', () => {
  it('lets a character from before paths choose, archiving what is above the new limits', async () => {
    const p = await newPlayer(db, 'Aldric');
    const running = await rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_birch', p_duration_seconds: 900 });
    await makeLegacy(p.charId);
    await setLevel(db, p.charId, 'smithing', 70);
    await setLevel(db, p.charId, 'mining', 50);
    await setLevel(db, p.charId, 'fishing', 45);

    const legacy = await rpc(db, p.uid, 'get_state');
    expect(legacy.character.primary_path).toBeNull();
    expect(legacy.skills.every((s: Json) => s.role === 'unassigned' && s.cap === 99)).toBe(true);

    // No new work without a path, but what was already running can still be collected.
    await elapse(db, running.activity.id, 900);
    await rpc(db, p.uid, 'claim_activity', { p_activity_id: running.activity.id });
    await expectError(rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_birch', p_duration_seconds: 900 }), 'PATH_REQUIRED');

    const chosen = await rpc(db, p.uid, 'choose_path', { p_primary_path: 'fisherman', p_secondary_path: 'blacksmith' });
    const s = (id: string) => skillOf(chosen, id);
    expect([s('fishing').level, s('fishing').archived_xp]).toEqual([45, 0]);
    expect([s('smithing').level, s('smithing').xp, s('smithing').archived_xp]).toEqual([60, XP_TABLE[60], XP_TABLE[70]! - XP_TABLE[60]!]);
    expect([s('mining').level, s('mining').archived_xp]).toEqual([40, XP_TABLE[50]! - XP_TABLE[40]!]);
    expect(chosen.character.path_chosen_at).not.toBeNull();

    // A free change within the first days brings archived experience back where the limit rises.
    const changed = await rpc(db, p.uid, 'choose_path', { p_primary_path: 'blacksmith', p_secondary_path: 'fisherman' });
    const c = (id: string) => skillOf(changed, id);
    expect([c('smithing').level, c('smithing').xp, c('smithing').archived_xp]).toEqual([70, XP_TABLE[70], 0]);
    expect([c('fishing').level, c('fishing').role, c('fishing').cap]).toEqual([45, 'secondary', 60]);
    expect(c('mining').level).toBe(40);
    expect(changed.character.path_chosen_at).toBe(chosen.character.path_chosen_at);

    // The same choice again changes nothing.
    await rpc(db, p.uid, 'choose_path', { p_primary_path: 'blacksmith', p_secondary_path: 'fisherman' });
    const rows = await db.query<{ reason: string }>('select reason from public.character_paths where character_id = $1 order by id', [
      p.charId,
    ]);
    expect(rows.rows.map((r) => r.reason)).toEqual(['creation', 'first_choice', 'free_change']);

    const chronicle = await rpc(db, p.uid, 'get_chronicle', { p_limit: 100 });
    const kinds = chronicle.map((e: Json) => e.type);
    expect(kinds.filter((k: string) => k === 'path.chosen')).toHaveLength(2);
    expect(kinds).toContain('path.changed');
  });

  it('keeps the path while work is running, and sets it after the free days', async () => {
    const p = await newPlayer(db, 'Maren', { primary: 'herbalist', secondary: 'explorer' });
    const running = await rpc(db, p.uid, 'start_activity', { p_action_id: 'gather_yarrow', p_duration_seconds: 900 });
    await expectError(rpc(db, p.uid, 'choose_path', { p_primary_path: 'explorer', p_secondary_path: 'herbalist' }), 'ACTIVITY_RUNNING');
    await rpc(db, p.uid, 'claim_activity', { p_activity_id: running.activity.id });

    await db.query(`update public.characters set path_chosen_at = now() - make_interval(secs => $2) where id = $1`, [
      p.charId,
      CONFIG.mastery.freeChangeSeconds + 60,
    ]);
    const state = await rpc(db, p.uid, 'get_state');
    expect(Date.parse(state.character.path_free_until)).toBeLessThan(Date.parse(state.server_now));
    await expectError(rpc(db, p.uid, 'choose_path', { p_primary_path: 'explorer', p_secondary_path: 'herbalist' }), 'PATH_LOCKED');
    // Choosing the same paths is still fine (nothing changes).
    await rpc(db, p.uid, 'choose_path', { p_primary_path: 'herbalist', p_secondary_path: 'explorer' });
  });

  it('keeps path history immutable', async () => {
    await expect(db.query(`update public.character_paths set primary_path = 'miner'`)).rejects.toThrow(/HISTORY_IS_IMMUTABLE/);
  });
});
