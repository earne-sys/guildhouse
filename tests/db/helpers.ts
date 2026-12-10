import type { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';

import { callRpc, createDatabase, GameRpcError } from '../../local-backend/db';

export { callRpc, createDatabase, GameRpcError };

export const PORTRAIT = { skin: 1, hair: 2, hairColor: 3, beard: 1, cloak: 4 };

/** Paths for test characters: Blacksmith with Mining as specialisation, unless a test says otherwise. */
export const PATHS = { p_primary_path: 'blacksmith', p_secondary_path: 'miner' };

// Loose shapes: the zod schemas in src/api validate these strictly.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

export interface Player {
  uid: string;
  charId: string;
  state: Json;
}

export async function newUser(db: PGlite): Promise<string> {
  const uid = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [uid, `${uid}@test.local`]);
  return uid;
}

export async function newPlayer(
  db: PGlite,
  name = 'Thoren',
  paths: { primary: string; secondary: string } = { primary: PATHS.p_primary_path, secondary: PATHS.p_secondary_path },
): Promise<Player> {
  const uid = await newUser(db);
  const state = await callRpc<Json>(db, uid, 'create_character', {
    p_name: name,
    p_portrait: PORTRAIT,
    p_primary_path: paths.primary,
    p_secondary_path: paths.secondary,
  });
  return { uid, charId: state.character.id, state };
}

export const rpc = <T = Json>(db: PGlite, uid: string | null, fn: string, args: Record<string, unknown> = {}) =>
  callRpc<T>(db, uid, fn, args);

/** Expects an RPC to fail with the given game error code (or SQLSTATE). */
export async function expectError(promise: Promise<unknown>, code: string): Promise<GameRpcError> {
  try {
    await promise;
  } catch (e) {
    expect(e).toBeInstanceOf(GameRpcError);
    const err = e as GameRpcError;
    expect([err.payload.message, err.payload.code]).toContain(code);
    return err;
  }
  throw new Error(`Expected error ${code}, but the call succeeded`);
}

/** Moves an activity into the past, as if `seconds` had passed since it started. */
export async function elapse(db: PGlite, activityId: string, seconds: number): Promise<void> {
  await db.query(
    `update public.activities
       set started_at = now() - make_interval(secs => $2),
           ends_at = now() - make_interval(secs => $2) + (ends_at - started_at)
     where id = $1`,
    [activityId, seconds],
  );
}

/** Grants items through the real helper so the ledger stays balanced. */
export async function give(db: PGlite, charId: string, itemId: string, qty: number): Promise<void> {
  await db.query(`select game_private.add_items($1, $2, $3, 'test_grant', null, gen_random_uuid())`, [charId, itemId, qty]);
}

export async function setLevel(db: PGlite, charId: string, skill: string, level: number): Promise<void> {
  await db.query(
    `update public.character_skills
       set level = $3, xp = (select xp_total from public.xp_levels where level = $3)
     where character_id = $1 and skill_id = $2`,
    [charId, skill, level],
  );
}

/** inventory == sum(ledger) for every stack, and owned instances == ledger instance rows. */
export async function expectLedgerBalanced(db: PGlite, charId: string): Promise<void> {
  const stacks = await db.query<{ item_id: string; inv: string; led: string }>(
    `select coalesce(i.item_id, l.item_id) as item_id, coalesce(i.qty, 0)::text as inv, coalesce(l.total, 0)::text as led
       from (select item_id, qty from public.inventory where character_id = $1) i
       full join (select item_id, sum(delta) as total from public.ledger
                  where character_id = $1 and instance_id is null group by item_id) l
         on l.item_id = i.item_id`,
    [charId],
  );
  for (const row of stacks.rows) expect(row.inv, `ledger for ${row.item_id}`).toBe(row.led);

  const instances = await db.query<{ owned: string; led: string }>(
    `select (select count(*) from public.item_instances where owner_id = $1 and status = 'owned')::text as owned,
            (select coalesce(sum(delta), 0) from public.ledger where character_id = $1 and instance_id is not null)::text as led`,
    [charId],
  );
  expect(instances.rows[0]!.owned).toBe(instances.rows[0]!.led);
}
