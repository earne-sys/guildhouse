/**
 * Runs the real Supabase migrations on PGlite (Postgres in WebAssembly) and
 * calls the game API the same way PostgREST does on Supabase: as the
 * `authenticated` role with the player's JWT claims set.
 * Used by the tests and by the local backend server.
 */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..');

export interface RpcError {
  code: string;
  message: string;
  details: string | null;
  hint: string | null;
}

export class GameRpcError extends Error {
  constructor(public readonly payload: RpcError) {
    super(payload.message);
  }
}

export function migrationFiles(): string[] {
  const dir = join(ROOT, 'supabase', 'migrations');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => join(dir, f));
}

/** Applies shim, migrations and seed to a database. */
export async function setupDatabase(db: PGlite): Promise<void> {
  await db.exec(readFileSync(join(__dirname, 'supabase-shim.sql'), 'utf8'));
  for (const file of migrationFiles()) {
    try {
      await db.exec(readFileSync(file, 'utf8'));
    } catch (e) {
      throw new Error(`Migration ${file} failed: ${(e as Error).message}`);
    }
  }
  await applySeed(db);
}

export async function applySeed(db: PGlite): Promise<void> {
  await db.exec(readFileSync(join(ROOT, 'supabase', 'seed.sql'), 'utf8'));
}

export async function createDatabase(dataDir?: string): Promise<PGlite> {
  const db = dataDir ? await PGlite.create(dataDir) : await PGlite.create();
  await setupDatabase(db);
  return db;
}

interface FnSignature {
  args: { name: string; type: string }[];
  readOnly: boolean;
}

const signatureCache = new WeakMap<PGlite, Map<string, FnSignature>>();

async function signatures(db: PGlite): Promise<Map<string, FnSignature>> {
  const cached = signatureCache.get(db);
  if (cached) return cached;
  const res = await db.query<{ name: string; argnames: string[] | null; argtypes: string[]; volatility: string }>(`
    select p.proname as name,
           p.proargnames as argnames,
           array(select format_type(t, null) from unnest(p.proargtypes) t) as argtypes,
           p.provolatile as volatility
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'`);
  const map = new Map<string, FnSignature>();
  for (const row of res.rows) {
    map.set(row.name, {
      args: (row.argtypes ?? []).map((type, i) => ({ name: row.argnames?.[i] ?? `$${i + 1}`, type })),
      readOnly: row.volatility !== 'v',
    });
  }
  signatureCache.set(db, map);
  return map;
}

function toRpcError(e: unknown): GameRpcError {
  const err = e as { code?: string; message?: string; detail?: string; hint?: string };
  return new GameRpcError({
    code: err.code ?? 'XX000',
    message: err.message ?? String(e),
    details: err.detail ?? null,
    hint: err.hint ?? null,
  });
}

/**
 * Calls public.<fn>(named args) as the given user, inside a transaction,
 * like PostgREST's /rest/v1/rpc/<fn>. Pass userId = null for an anonymous call.
 */
export async function callRpc<T = unknown>(
  db: PGlite,
  userId: string | null,
  fn: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const sig = (await signatures(db)).get(fn);
  if (!sig) {
    throw new GameRpcError({ code: 'PGRST202', message: `Could not find the function public.${fn}`, details: null, hint: null });
  }
  const params: unknown[] = [];
  const parts: string[] = [];
  for (const [key, value] of Object.entries(args)) {
    const arg = sig.args.find((a) => a.name === key);
    if (!arg) {
      throw new GameRpcError({ code: 'PGRST202', message: `public.${fn} has no parameter ${key}`, details: null, hint: null });
    }
    params.push(value === null || value === undefined ? null : arg.type === 'jsonb' ? JSON.stringify(value) : value);
    parts.push(`${key} => $${params.length}::${arg.type}`);
  }
  const claims = JSON.stringify(userId ? { sub: userId, role: 'authenticated' } : { role: 'anon' });
  try {
    return await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [
        claims,
        userId ?? '',
      ]);
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`);
      const res = await tx.query<{ r: T }>(`select public.${fn}(${parts.join(', ')}) as r`, params);
      return res.rows[0]?.r as T;
    });
  } catch (e) {
    if (e instanceof GameRpcError) throw e;
    throw toRpcError(e);
  }
}
