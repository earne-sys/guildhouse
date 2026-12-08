import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { createDatabase, expectError, newPlayer, rpc } from './helpers';

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});

/** Runs raw SQL as a signed-in player, the way a hand-crafted API request would. */
async function asPlayer(uid: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [
      JSON.stringify({ sub: uid, role: 'authenticated' }),
      uid,
    ]);
    await tx.exec('set local role authenticated');
    return tx.query(sql, params);
  });
}

describe('security', () => {
  it('requires a signed-in player', async () => {
    await expect(rpc(db, null, 'get_state')).rejects.toThrow(/permission denied/);
  });

  it("keeps players out of each other's activities and contracts", async () => {
    const a = await newPlayer(db, 'Aldric');
    const b = await newPlayer(db, 'Brann');
    const started = await rpc(db, a.uid, 'start_activity', { p_action_id: 'chop_birch', p_duration_seconds: 900 });
    await expectError(rpc(db, b.uid, 'claim_activity', { p_activity_id: started.activity.id }), 'NOT_FOUND');
    await expectError(rpc(db, b.uid, 'fulfil_contract', { p_contract_id: a.state.contracts[0].id }), 'NOT_FOUND');
    const toolOfA = a.state.tools[0].id;
    await expectError(rpc(db, b.uid, 'equip_tool', { p_instance_id: toolOfA }), 'NOT_FOUND');
  });

  it('only shows a player their own rows', async () => {
    const a = await newPlayer(db, 'Elara');
    const b = await newPlayer(db, 'Rowan');
    const chars = await asPlayer(a.uid, 'select id from public.characters');
    expect(chars.rows).toEqual([{ id: a.charId }]);
    const inv = await asPlayer(a.uid, 'select character_id from public.inventory');
    expect(inv.rows.every((r) => (r as { character_id: string }).character_id === a.charId)).toBe(true);
    const events = await asPlayer(b.uid, 'select e.id from public.events e');
    const own = await db.query('select event_id from public.event_participants where character_id = $1', [b.charId]);
    expect(events.rows.length).toBe(own.rows.length);
    const content = await asPlayer(a.uid, 'select count(*)::int as n from public.items');
    expect((content.rows[0] as { n: number }).n).toBeGreaterThan(20);
  });

  it('refuses direct writes, even to your own rows', async () => {
    const a = await newPlayer(db, 'Mira');
    await expect(asPlayer(a.uid, `update public.inventory set qty = 9999 where character_id = $1`, [a.charId])).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      asPlayer(a.uid, `insert into public.inventory (character_id, item_id, qty) values ($1, 'golden_riverfish', 5)`, [a.charId]),
    ).rejects.toThrow(/permission denied/);
    await expect(asPlayer(a.uid, `update public.character_skills set level = 99`)).rejects.toThrow(/permission denied/);
    await expect(asPlayer(a.uid, `delete from public.events`)).rejects.toThrow(/permission denied/);
  });

  it('keeps the private helpers private', async () => {
    const a = await newPlayer(db, 'Edran');
    await expect(
      asPlayer(a.uid, `select game_private.add_items($1, 'coin', 1000000, 'cheat', null, gen_random_uuid())`, [a.charId]),
    ).rejects.toThrow(/permission denied/);
  });
});
