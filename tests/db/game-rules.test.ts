import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/content/config';
import { XP_TABLE } from '../../src/content/xp';
import {
  createDatabase,
  elapse,
  expectError,
  expectLedgerBalanced,
  give,
  type Json,
  newPlayer,
  newUser,
  PATHS,
  PORTRAIT,
  rpc,
  setLevel,
} from './helpers';

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});

describe('character creation', () => {
  it('starts an ordinary traveller with coins, worn tools and a contract board', async () => {
    const { state } = await newPlayer(db);
    expect(state.character.name).toBe('Thoren');
    expect(state.character.day).toBe(1);
    expect(state.inventory).toEqual({ coin: CONFIG.startingCoins });
    expect(state.tools.map((t: Json) => t.item_id).sort()).toEqual([...CONFIG.startingTools].sort());
    expect(state.tools.every((t: Json) => t.equipped && t.origin.kind === 'starter')).toBe(true);
    expect(Object.keys(state.equipment).sort()).toEqual(['axe', 'pickaxe', 'rod', 'sickle']);
    expect(state.skills).toHaveLength(6);
    expect(state.skills.every((s: Json) => s.level === 1 && s.xp === 0)).toBe(true);
    expect(state.contracts).toHaveLength(CONFIG.contractSlots);
    expect(state.achievements.map((a: Json) => a.id)).toEqual(['arrived', 'chose_path']);
    expect(state.activity).toBeNull();
  });

  it('allows one living character per account', async () => {
    const { uid } = await newPlayer(db);
    await expectError(rpc(db, uid, 'create_character', { p_name: 'Again', p_portrait: PORTRAIT, ...PATHS }), 'CHARACTER_EXISTS');
  });

  it('returns no character before creation', async () => {
    const uid = await newUser(db);
    const state = await rpc(db, uid, 'get_state');
    expect(state.character).toBeNull();
    expect(state.content_version).toMatch(/^[0-9a-f]{12}$/);
  });

  it('validates names', async () => {
    for (const bad of ['A', 'Thoren the Unbelievably Long', 'Th0ren', 'Thor!', 'Two  Spaces', '   ', 'x_y']) {
      const uid = await newUser(db);
      await expectError(rpc(db, uid, 'create_character', { p_name: bad, p_portrait: PORTRAIT, ...PATHS }), 'BAD_NAME');
    }
    for (const good of ["O'Brien", 'Anne-Marie', 'Zofia Łęcka', 'Şükrü Ağaoğlu', '  Elara  ']) {
      const uid = await newUser(db);
      const s = await rpc(db, uid, 'create_character', { p_name: good, p_portrait: PORTRAIT, ...PATHS });
      expect(s.character.name).toBe(good.trim());
    }
  });

  it('validates portraits', async () => {
    const cases = [{ ...PORTRAIT, skin: 99 }, { ...PORTRAIT, hair: 1.5 }, { skin: 1 }, { ...PORTRAIT, cloak: -1 }, null];
    for (const portrait of cases) {
      const uid = await newUser(db);
      await expectError(rpc(db, uid, 'create_character', { p_name: 'Elara', p_portrait: portrait, ...PATHS }), 'BAD_PORTRAIT');
    }
  });
});

describe('gathering', () => {
  it('pays out from server time, exactly once', async () => {
    const p = await newPlayer(db);
    const started = await rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_birch', p_duration_seconds: 3600 });
    const act = started.activity;
    expect(act.snapshot).toMatchObject({ kind: 'gather', level: 1, success: 0.6, attempt_seconds: 90, tool_item: 'worn_axe' });

    await elapse(db, act.id, 3600 + 500); // collected a while after it finished
    const first = await rpc(db, p.uid, 'claim_activity', { p_activity_id: act.id });
    expect(first.result.attempts).toBe(40); // capped at the chosen hour, not 4100 s
    expect(first.result.stopped_early).toBe(false);
    expect(first.result.gained.birch_log).toBe(first.result.successes);
    expect(first.result.xp).toBe(first.result.successes * 8);
    expect(first.state.activity).toBeNull();
    expect(first.state.inventory.birch_log).toBe(first.result.successes);

    const second = await rpc(db, p.uid, 'claim_activity', { p_activity_id: act.id });
    expect(second.result).toEqual(first.result);
    expect(second.state.inventory.birch_log).toBe(first.result.successes);
    await expectLedgerBalanced(db, p.charId);
  });

  it('stops early and pays only for completed attempts', async () => {
    const p = await newPlayer(db);
    const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'mine_stone', p_duration_seconds: 28800 });
    await elapse(db, s.activity.id, 1000); // 12.5 attempts of 80 s
    const c = await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    expect(c.result.stopped_early).toBe(true);
    expect(c.result.attempts).toBe(12);
    expect(c.state.activity).toBeNull();
  });

  it('pays nothing for an instant cancel', async () => {
    const p = await newPlayer(db);
    const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'gather_yarrow', p_duration_seconds: 900 });
    const c = await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    expect(c.result).toMatchObject({ attempts: 0, successes: 0, xp: 0, gained: {} });
  });

  it('levels up and records history', async () => {
    const p = await newPlayer(db);
    const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'gather_yarrow', p_duration_seconds: 36000 });
    await elapse(db, s.activity.id, 36000);
    const c = await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    const skill = c.state.skills.find((x: Json) => x.id === 'herbalism');
    expect(skill.xp).toBe(c.result.xp);
    expect(skill.level).toBe(c.result.level_to);
    expect(c.result.level_to).toBeGreaterThan(5);
    expect(skill.level_xp).toBe(XP_TABLE[skill.level]);
    expect(skill.next_level_xp).toBe(XP_TABLE[skill.level + 1]);
    expect(c.result.achievements).toContain('skill_herbalism_5');
    expect(c.result.words).toEqual(expect.arrayContaining(['first_chore', 'blisters']));
    expect(c.state.counters['gathered:yarrow']).toBe(c.result.gained.yarrow);
    expect(c.state.counters['successes:herbalism']).toBe(c.result.successes);
    expect(c.state.counters['activities_total']).toBe(1);
  });

  it('produces plausible success rates over many attempts', async () => {
    const p = await newPlayer(db);
    let attempts = 0;
    let successes = 0;
    for (let i = 0; i < 3; i++) {
      const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'fish_perch', p_duration_seconds: 36000 });
      await elapse(db, s.activity.id, 36000);
      const c = await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
      attempts += c.result.attempts;
      successes += c.result.successes;
      // Boots are a main drop of the perch shallows, ~5% of catches.
      const boots = c.result.gained.old_boot ?? 0;
      expect(boots + (c.result.gained.perch ?? 0)).toBe(c.result.successes);
    }
    // Success rate rises with level from 0.55; with ~1270 attempts it must land in a sane band.
    const rate = successes / attempts;
    expect(rate).toBeGreaterThan(0.5);
    expect(rate).toBeLessThan(0.75);
    const state = await rpc(db, p.uid, 'get_state');
    if ((state.counters['gathered:old_boot'] ?? 0) > 0) {
      expect(state.achievements.map((a: Json) => a.id)).toContain('first_old_boot');
      expect(state.words.map((w: Json) => w.id)).toContain('river_joke');
    }
    await expectLedgerBalanced(db, p.charId);
  });

  it('rejects invalid starts', async () => {
    const p = await newPlayer(db);
    await expectError(rpc(db, p.uid, 'start_activity', { p_action_id: 'nope', p_duration_seconds: 900 }), 'UNKNOWN_ACTION');
    await expectError(rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_ash', p_duration_seconds: 900 }), 'LEVEL_TOO_LOW');
    await expectError(rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_birch', p_duration_seconds: 1234 }), 'BAD_DURATION');
    await expectError(rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_birch' }), 'BAD_DURATION');
    await rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_birch', p_duration_seconds: 900 });
    await expectError(rpc(db, p.uid, 'start_activity', { p_action_id: 'mine_stone', p_duration_seconds: 900 }), 'ACTIVITY_RUNNING');
  });

  it('uses better tools for faster attempts', async () => {
    const p = await newPlayer(db);
    await setLevel(db, p.charId, 'woodcutting', 20);
    await db.query(`select game_private.create_instance($1, 'steel_axe', '{"kind":"test"}', 'test_grant', null, gen_random_uuid())`, [
      p.charId,
    ]);
    const state = await rpc(db, p.uid, 'get_state');
    const steel = state.tools.find((t: Json) => t.item_id === 'steel_axe');
    await rpc(db, p.uid, 'equip_tool', { p_instance_id: steel.id });
    const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_birch', p_duration_seconds: 900 });
    expect(s.activity.snapshot.attempt_seconds).toBeCloseTo(90 * 0.65);
    expect(s.activity.snapshot.success).toBeCloseTo(0.79);
  });
});

describe('smithing', () => {
  it('reserves materials, refunds unused ones and keeps the ledger balanced', async () => {
    const p = await newPlayer(db);
    await give(db, p.charId, 'iron_ore', 10);
    await give(db, p.charId, 'birch_log', 5);
    const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'smelt_iron_bar', p_quantity: 5 });
    expect(s.inventory.iron_ore).toBeUndefined(); // all 10 reserved
    expect(s.activity.planned_count).toBe(5);
    await elapse(db, s.activity.id, 150); // 2.5 crafts of 60 s
    const c = await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    expect(c.result.crafts).toBe(2);
    expect(c.result.gained).toEqual({ iron_bar: 2 });
    expect(c.result.consumed).toEqual({ birch_log: 2, iron_ore: 4 });
    expect(c.result.refunded).toEqual({ birch_log: 3, iron_ore: 6 });
    expect(c.state.inventory).toMatchObject({ iron_bar: 2, iron_ore: 6, birch_log: 3 });
    expect(c.result.achievements).toContain('first_iron_bar');
    await expectLedgerBalanced(db, p.charId);
  });

  it('refuses to start without materials and leaves nothing behind', async () => {
    const p = await newPlayer(db);
    await give(db, p.charId, 'iron_ore', 3);
    await give(db, p.charId, 'birch_log', 5);
    await expectError(rpc(db, p.uid, 'start_activity', { p_action_id: 'smelt_iron_bar', p_quantity: 2 }), 'NOT_ENOUGH_ITEMS');
    const state = await rpc(db, p.uid, 'get_state');
    expect(state.activity).toBeNull();
    expect(state.inventory).toMatchObject({ iron_ore: 3, birch_log: 5 });
    await expectError(rpc(db, p.uid, 'start_activity', { p_action_id: 'smelt_iron_bar', p_quantity: 0 }), 'BAD_QUANTITY');
    await expectError(rpc(db, p.uid, 'start_activity', { p_action_id: 'smelt_iron_bar', p_quantity: 601 }), 'TOO_LONG');
    await expectLedgerBalanced(db, p.charId);
  });

  it('forges tools with provenance and equips them when they are better and usable', async () => {
    const p = await newPlayer(db);
    await setLevel(db, p.charId, 'smithing', 8);
    await give(db, p.charId, 'iron_bar', 5);
    await give(db, p.charId, 'birch_log', 4);

    // Woodcutting is still 1, so the iron axe (needs 5) is kept but not equipped.
    let s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'forge_iron_axe', p_quantity: 1 });
    await elapse(db, s.activity.id, 300);
    let c = await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    const axe = c.state.tools.find((t: Json) => t.item_id === 'iron_axe');
    expect(axe.origin).toMatchObject({ kind: 'crafted', by_name: 'Thoren', by: p.charId, region: 'greenlands' });
    expect(axe.equipped).toBe(false);
    expect(c.result.auto_equipped).toEqual([]);
    expect(c.result.achievements).toContain('first_tool');
    expect(c.result.words).toContain('mostly_works');
    await expectError(rpc(db, p.uid, 'equip_tool', { p_instance_id: axe.id }), 'LEVEL_TOO_LOW');

    // With Mining 10 the new pickaxe is equipped straight away.
    await setLevel(db, p.charId, 'mining', 10);
    s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'forge_iron_pickaxe', p_quantity: 1 });
    await elapse(db, s.activity.id, 360);
    c = await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    const pick = c.state.tools.find((t: Json) => t.item_id === 'iron_pickaxe');
    expect(pick.equipped).toBe(true);
    expect(c.state.equipment.pickaxe).toBe(pick.id);
    expect(c.result.auto_equipped).toEqual([{ slot: 'pickaxe', item_id: 'iron_pickaxe', instance_id: pick.id }]);

    const chronicle = await rpc(db, p.uid, 'get_chronicle');
    expect(chronicle.filter((e: Json) => e.type === 'item.crafted').map((e: Json) => e.facts.item)).toEqual([
      'iron_pickaxe',
      'iron_axe',
    ]);
    await expectLedgerBalanced(db, p.charId);
  });
});

describe('contracts', () => {
  it('pays coins, records history and posts a new request', async () => {
    const p = await newPlayer(db);
    const contract = p.state.contracts[0];
    const template = (await db.query<{ item_id: string; qty: number; reward_coins: number }>(
      'select item_id, qty, reward_coins from public.contract_templates where id = $1',
      [contract.template_id],
    )).rows[0]!;

    await expectError(rpc(db, p.uid, 'fulfil_contract', { p_contract_id: contract.id }), 'NOT_ENOUGH_ITEMS');
    await give(db, p.charId, template.item_id, template.qty + 2);

    const f = await rpc(db, p.uid, 'fulfil_contract', { p_contract_id: contract.id });
    expect(f.result.reward_coins).toBe(template.reward_coins);
    expect(f.state.inventory.coin).toBe(CONFIG.startingCoins + template.reward_coins);
    expect(f.state.inventory[template.item_id]).toBe(2);
    expect(f.state.contracts).toHaveLength(CONFIG.contractSlots);
    expect(f.state.contracts.map((c: Json) => c.id)).not.toContain(contract.id);
    expect(f.result.achievements).toContain('first_contract');

    const again = await rpc(db, p.uid, 'fulfil_contract', { p_contract_id: contract.id });
    expect(again.result).toEqual(f.result);
    expect(again.state.inventory.coin).toBe(CONFIG.startingCoins + template.reward_coins);
    await expectLedgerBalanced(db, p.charId);
  });

  it('lets a request be set aside only after it has waited a while', async () => {
    const p = await newPlayer(db);
    const contract = p.state.contracts[0];
    await expectError(rpc(db, p.uid, 'set_aside_contract', { p_contract_id: contract.id }), 'TOO_SOON');
    await db.query(`update public.contracts set posted_at = now() - interval '3 hours' where id = $1`, [contract.id]);
    const s = await rpc(db, p.uid, 'set_aside_contract', { p_contract_id: contract.id });
    expect(s.contracts).toHaveLength(CONFIG.contractSlots);
    expect(s.contracts.map((c: Json) => c.template_id)).not.toContain(contract.template_id);
    await expectError(rpc(db, p.uid, 'fulfil_contract', { p_contract_id: contract.id }), 'CONTRACT_CLOSED');
  });

  it('only posts requests the character can meet', async () => {
    const p = await newPlayer(db);
    const rows = await db.query<{ min_level: number }>(
      `select t.min_level from public.contracts c join public.contract_templates t on t.id = c.template_id
       where c.character_id = $1`,
      [p.charId],
    );
    expect(rows.rows.every((r) => r.min_level === 1)).toBe(true);
  });
});

describe('earned words and chronicle', () => {
  it('only lets a character speak words they have earned', async () => {
    const p = await newPlayer(db);
    await expectError(rpc(db, p.uid, 'choose_words', { p_template_id: 'golden_fish' }), 'WORDS_NOT_EARNED');
    const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_birch', p_duration_seconds: 900 });
    await elapse(db, s.activity.id, 900);
    await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    const chosen = await rpc(db, p.uid, 'choose_words', { p_template_id: 'first_chore' });
    expect(chosen.character.chosen_words).toBe('first_chore');
    const cleared = await rpc(db, p.uid, 'choose_words', { p_template_id: null });
    expect(cleared.character.chosen_words).toBeNull();
  });

  it('pages through the chronicle, newest first, without routine entries', async () => {
    const p = await newPlayer(db);
    const s = await rpc(db, p.uid, 'start_activity', { p_action_id: 'chop_birch', p_duration_seconds: 900 });
    await elapse(db, s.activity.id, 900);
    await rpc(db, p.uid, 'claim_activity', { p_activity_id: s.activity.id });
    const all = await rpc(db, p.uid, 'get_chronicle', { p_limit: 100 });
    expect(all.map((e: Json) => e.type)).not.toContain('activity.completed');
    expect(all.at(-1).type).toBe('character.arrived');
    const seqs = all.map((e: Json) => Number(e.seq));
    expect([...seqs].sort((a, b) => b - a)).toEqual(seqs);
    const page = await rpc(db, p.uid, 'get_chronicle', { p_before_seq: all[0].seq, p_limit: 1 });
    expect(page).toHaveLength(1);
    expect(page[0].seq).toBe(all[1].seq);
  });

  it('keeps history immutable', async () => {
    await expect(db.query(`update public.events set facts = '{}'`)).rejects.toThrow(/HISTORY_IS_IMMUTABLE/);
    await expect(db.query(`update public.ledger set delta = 999`)).rejects.toThrow(/HISTORY_IS_IMMUTABLE/);
  });

  it('re-running the seed changes nothing', async () => {
    const before = await db.query(`select value from public.game_config where key = 'content_version'`);
    const { applySeed } = await import('../../local-backend/db');
    await applySeed(db);
    const after = await db.query(`select value from public.game_config where key = 'content_version'`);
    expect(after.rows).toEqual(before.rows);
  });
});
