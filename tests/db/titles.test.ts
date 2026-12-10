import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { levelForXp, XP_TABLE } from '../../src/content/xp';
import { createDatabase, elapse, give, type Json, newPlayer, rpc, setLevel } from './helpers';

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});

const skillOf = (state: Json, id: string) => state.skills.find((s: Json) => s.id === id);
const ids = (state: Json) => state.titles.map((t: Json) => t.id) as string[];

/** Runs a gathering action and collects it. */
async function gather(uid: string, actionId = 'chop_birch', seconds = 900) {
  const started = await rpc(db, uid, 'start_activity', { p_action_id: actionId, p_duration_seconds: seconds });
  await elapse(db, started.activity.id, seconds);
  return rpc(db, uid, 'claim_activity', { p_activity_id: started.activity.id });
}

async function setConfig(key: string, value: unknown) {
  await db.query(`update public.game_config set value = $2::jsonb where key = $1`, [key, JSON.stringify(value)]);
}

async function config(key: string): Promise<unknown> {
  return (await db.query<{ value: unknown }>(`select value from public.game_config where key = $1`, [key])).rows[0]!.value;
}

describe('profession titles', () => {
  it('starts every character with the first title of each open profession, quietly', async () => {
    const p = await newPlayer(db, 'Hilde', { primary: 'blacksmith', secondary: 'miner' });
    expect(ids(p.state).sort()).toEqual(['blacksmith_1', 'explorer_1', 'fisherman_1', 'herbalist_1', 'miner_1', 'woodcutter_1']);
    expect(p.state.character.title).toBe('blacksmith_1');
    expect(skillOf(p.state, 'fishing').title).toBe('fisherman_1');
    const chronicle = await rpc(db, p.uid, 'get_chronicle', { p_limit: 100 });
    expect(chronicle.filter((e: Json) => e.type === 'title.unlocked')).toEqual([]);
  });

  it('holds each title from its milestone until the next one', async () => {
    const p = await newPlayer(db, 'Garrick', { primary: 'woodcutter', secondary: 'herbalist' });
    const title = async (level: number) => {
      await setLevel(db, p.charId, 'woodcutting', level);
      return skillOf(await rpc(db, p.uid, 'get_state'), 'woodcutting').title;
    };
    expect(await title(9)).toBe('woodcutter_1');
    expect(await title(10)).toBe('woodcutter_10');
    expect(await title(19)).toBe('woodcutter_10');
    expect(await title(20)).toBe('woodcutter_20');
    expect(await title(64)).toBe('woodcutter_60');
    expect(await title(65)).toBe('woodcutter_65');
    expect(await title(98)).toBe('woodcutter_95');
    expect(await title(99)).toBe('woodcutter_99');
  });

  it('records several milestones crossed by one reward, each once, in the chronicle', async () => {
    const p = await newPlayer(db, 'Thoren', { primary: 'blacksmith', secondary: 'miner' });
    // Level 9, with nearly enough experience for level 20: one craft crosses 10 and 20.
    await db.query(`update public.character_skills set level = 9, xp = $2 where character_id = $1 and skill_id = 'smithing'`, [
      p.charId,
      XP_TABLE[20]! - 5,
    ]);
    await give(db, p.charId, 'iron_ore', 2);
    await give(db, p.charId, 'birch_log', 1);
    const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'smelt_iron_bar', p_quantity: 1 });
    await elapse(db, s.activity.id, 60);
    const { result, state } = await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    expect([result.level_from, result.level_to]).toEqual([9, 20]);
    expect(result.titles).toEqual(['blacksmith_10', 'blacksmith_20']);
    expect(state.character.title).toBe('blacksmith_20');

    // Exactly once: the repeated claim returns the stored result, and nothing is recorded twice.
    const again = await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    expect(again.result.titles).toEqual(['blacksmith_10', 'blacksmith_20']);
    const progress = await db.query<{ p: Json }>(`select game_private.evaluate_progress($1, null) as p`, [p.charId]);
    expect(progress.rows[0]!.p.titles).toEqual([]);
    const rows = await db.query(`select title_id from public.character_titles where character_id = $1 and title_id like 'blacksmith_%'`, [
      p.charId,
    ]);
    expect(rows.rows).toHaveLength(3);
    await expect(
      db.query(`insert into public.character_titles (character_id, title_id, event_id)
                select character_id, title_id, event_id from public.character_titles
                where character_id = $1 and title_id = 'blacksmith_10'`, [p.charId]),
    ).rejects.toThrow(/duplicate key/);

    const chronicle = await rpc(db, p.uid, 'get_chronicle', { p_limit: 100 });
    const unlocked = chronicle.filter((e: Json) => e.type === 'title.unlocked').map((e: Json) => e.facts);
    expect(unlocked.map((f: Json) => [f.title, f.milestone, f.level, f.role])).toEqual([
      ['blacksmith_20', 20, 20, 'primary'],
      ['blacksmith_10', 10, 20, 'primary'],
    ]);
  });

  it('stops titles at each limit, and keeps titles above 60 for the profession', async () => {
    const p = await newPlayer(db, 'Mira', { primary: 'blacksmith', secondary: 'miner' });
    await setLevel(db, p.charId, 'woodcutting', 40); // general: limit 40
    await setLevel(db, p.charId, 'mining', 60); // secondary: limit 60
    const { state } = await gather(p.uid);
    expect(skillOf(state, 'woodcutting').title).toBe('woodcutter_40');
    expect(skillOf(state, 'mining').title).toBe('miner_60');
    expect(ids(state)).toEqual(expect.arrayContaining(['woodcutter_40', 'miner_60']));
    expect(ids(state)).not.toContain('woodcutter_50');

    // Even if a specialisation could go higher, titles above 60 stay with the profession.
    const mastery = (await config('mastery')) as Json;
    await setConfig('mastery', { ...mastery, secondary: 70 });
    try {
      await setLevel(db, p.charId, 'mining', 65);
      const after = (await gather(p.uid)).state;
      expect(skillOf(after, 'mining').title).toBe('miner_60');
      expect(ids(after)).not.toContain('miner_65');
    } finally {
      await setConfig('mastery', mastery);
    }
  });

  it('keeps earned titles after a profession change, but shows the active one as current', async () => {
    const p = await newPlayer(db, 'Edda', { primary: 'blacksmith', secondary: 'miner' });
    await setLevel(db, p.charId, 'smithing', 70);
    const before = (await gather(p.uid)).state;
    expect(ids(before)).toEqual(expect.arrayContaining(['blacksmith_60', 'blacksmith_65', 'blacksmith_70']));

    const changed = await rpc(db, p.uid, 'choose_path', { p_primary_path: 'miner', p_secondary_path: 'blacksmith' });
    expect(skillOf(changed, 'smithing').level).toBe(60);
    expect(skillOf(changed, 'smithing').title).toBe('blacksmith_60');
    expect(changed.character.title).toBe('miner_1');
    expect(ids(changed)).toEqual(expect.arrayContaining(['blacksmith_65', 'blacksmith_70']));
  });

  it('never gives titles of professions that are not open yet', async () => {
    const stored = await db.query<{ n: number; on: number }>(
      `select count(*)::int as n, count(*) filter (where enabled)::int as on from public.titles where path_id = 'merchant'`,
    );
    expect(stored.rows[0]).toEqual({ n: 15, on: 0 });
    // Even switched on by mistake, a profession without a skill gives nothing.
    await db.query(`update public.titles set enabled = true where path_id = 'merchant'`);
    try {
      const p = await newPlayer(db, 'Brann');
      expect(ids(p.state).filter((id) => id.startsWith('merchant_'))).toEqual([]);
    } finally {
      await db.query(`update public.titles set enabled = false where path_id = 'merchant'`);
    }
  });

  it('lets a player hide their titles from others', async () => {
    const p = await newPlayer(db, 'Rowan');
    expect(p.state.character.titles_hidden).toBe(false);
    expect((await rpc(db, p.uid, 'set_titles_hidden', { p_hidden: true })).character.titles_hidden).toBe(true);
    expect((await rpc(db, p.uid, 'set_titles_hidden', { p_hidden: false })).character.titles_hidden).toBe(false);
  });
});

describe('historical titles', () => {
  it('gives a first-ever title to one character per persistent world, and none in a prototype world', async () => {
    const first = await newPlayer(db, 'Wenna', { primary: 'blacksmith', secondary: 'miner' });
    const second = await newPlayer(db, 'Bram', { primary: 'blacksmith', secondary: 'miner' });
    for (const p of [first, second]) {
      await db.query(`update public.character_skills set level = 98, xp = $2 where character_id = $1 and skill_id = 'smithing'`, [
        p.charId,
        XP_TABLE[99]! - 1,
      ]);
    }
    expect(levelForXp(XP_TABLE[99]! - 1)).toBe(98);

    const forge = async (p: { uid: string; charId: string }) => {
      await give(db, p.charId, 'iron_ore', 2);
      await give(db, p.charId, 'birch_log', 1);
      const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'smelt_iron_bar', p_quantity: 1 });
      await elapse(db, s.activity.id, 60);
      return rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    };

    // The prototype world is not persistent: reaching 99 is a profession title only.
    const quiet = await forge(first);
    expect(quiet.result.level_to).toBe(99);
    expect(quiet.result.titles).toContain('blacksmith_99');
    expect(quiet.result.titles).not.toContain('first_forgemaster');

    await setConfig('world_persistent', true);
    try {
      const claimed = await forge(first);
      expect(claimed.result.titles).toEqual(['first_forgemaster']);
      const row = await db.query(`select character_id from public.world_firsts where title_id = 'first_forgemaster'`);
      expect(row.rows).toEqual([{ character_id: first.charId }]);

      const late = await forge(second);
      expect(late.result.level_to).toBe(99);
      expect(late.result.titles).not.toContain('first_forgemaster');
      expect(ids(late.state)).not.toContain('first_forgemaster');

      const chronicle = await rpc(db, first.uid, 'get_chronicle', { p_limit: 100 });
      const event = chronicle.find((e: Json) => e.type === 'title.unlocked' && e.facts.title === 'first_forgemaster');
      expect(event.facts).toMatchObject({ category: 'historical', world_first: true });
    } finally {
      await setConfig('world_persistent', false);
    }
  });

  it('keeps title history immutable', async () => {
    await expect(db.query(`update public.character_titles set level = 1`)).rejects.toThrow(/HISTORY_IS_IMMUTABLE/);
    await expect(db.query(`update public.world_firsts set claimed_at = now()`)).rejects.toThrow(/HISTORY_IS_IMMUTABLE/);
  });

  it('only lets a signed-in player hide their titles', async () => {
    await expect(rpc(db, null, 'set_titles_hidden', { p_hidden: true })).rejects.toThrow(/permission denied/);
  });
});
