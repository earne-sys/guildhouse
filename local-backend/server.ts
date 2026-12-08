/**
 * Local backend: plays The Guildhouse without a Supabase project.
 *
 *   npm run local
 *
 * Runs the real migrations on PGlite (stored in .local-db/) and answers the
 * small part of the Supabase HTTP API that the app uses:
 *   - Auth (GoTrue):    /auth/v1/signup, /auth/v1/token, /auth/v1/user, /auth/v1/logout
 *   - RPC (PostgREST):  POST /rest/v1/rpc/<function>
 * plus a development-only fast-forward for testing timers.
 *
 * It is a development tool. Real players always use Supabase.
 */
import { PGlite } from '@electric-sql/pglite';
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { basename, join } from 'node:path';

import { applySeed, callRpc, GameRpcError, migrationFiles } from './db';

const PORT = Number(process.env.PORT ?? 54321);
const DATA_DIR = process.env.LOCAL_DB_DIR ?? join(__dirname, '..', '.local-db');
const PUBLISHABLE_KEY = 'local-dev-key';
const ACCESS_TOKEN_SECONDS = 3600;

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

async function openDatabase(): Promise<PGlite> {
  mkdirSync(DATA_DIR, { recursive: true });
  const db = await PGlite.create(DATA_DIR);
  const fresh = !(await db.query(`select to_regclass('local_meta.migrations') as t`)).rows.some(
    (r) => (r as { t: string | null }).t,
  );
  if (fresh) {
    await db.exec(readFileSync(join(__dirname, 'supabase-shim.sql'), 'utf8'));
    await db.exec(`
      create schema local_meta;
      create table local_meta.migrations (name text primary key, applied_at timestamptz not null default now());
      create table local_meta.refresh_tokens (token text primary key, user_id uuid not null, created_at timestamptz not null default now());
      create table local_meta.settings (key text primary key, value text not null);
      insert into local_meta.settings values ('jwt_secret', '${randomBytes(32).toString('hex')}');
    `);
  }
  const applied = new Set(
    (await db.query<{ name: string }>('select name from local_meta.migrations')).rows.map((r) => r.name),
  );
  for (const file of migrationFiles()) {
    const name = basename(file);
    if (applied.has(name)) continue;
    await db.exec(readFileSync(file, 'utf8'));
    await db.query('insert into local_meta.migrations (name) values ($1)', [name]);
    console.log(`  applied migration ${name}`);
  }
  await applySeed(db);
  return db;
}

// ---------------------------------------------------------------------------
// Tokens and passwords
// ---------------------------------------------------------------------------

const b64url = (buf: Buffer | string) => Buffer.from(buf).toString('base64url');

function signJwt(payload: Record<string, unknown>, secret: string): string {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

function verifyJwt(token: string, secret: string): Record<string, unknown> | null {
  const [head, body, sig] = token.split('.');
  if (!head || !body || !sig) return null;
  const expected = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  if (expected.length !== sig.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
  if (typeof payload.exp === 'number' && payload.exp < Date.now() / 1000) return null;
  return payload;
}

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${scryptSync(password, salt, 32).toString('hex')}`;
}

function checkPassword(password: string, stored: string | null): boolean {
  const [kind, salt, hash] = (stored ?? '').split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const actual = scryptSync(password, Buffer.from(salt, 'hex'), 32);
  return timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}

interface UserRow {
  id: string;
  email: string;
  created_at: string;
}

function userJson(u: UserRow) {
  return {
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: u.created_at,
    phone: '',
    confirmed_at: u.created_at,
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    identities: [],
    created_at: u.created_at,
    updated_at: u.created_at,
    is_anonymous: false,
  };
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

function send(res: ServerResponse, status: number, body?: unknown) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers':
      'authorization, apikey, content-type, x-client-info, x-supabase-api-version, accept-profile, content-profile, prefer',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

const authError = (res: ServerResponse, status: number, code: string, msg: string) =>
  send(res, status, { code: status, error_code: code, msg, error: code, error_description: msg });

async function main() {
  console.log('Starting The Guildhouse local backend…');
  const db = await openDatabase();
  const secret = (await db.query<{ value: string }>(`select value from local_meta.settings where key = 'jwt_secret'`)).rows[0]!
    .value;

  async function issueSession(user: UserRow) {
    const now = Math.floor(Date.now() / 1000);
    const access_token = signJwt(
      {
        sub: user.id,
        aud: 'authenticated',
        role: 'authenticated',
        email: user.email,
        iat: now,
        exp: now + ACCESS_TOKEN_SECONDS,
        session_id: randomUUID(),
        is_anonymous: false,
      },
      secret,
    );
    const refresh_token = randomBytes(24).toString('base64url');
    await db.query('insert into local_meta.refresh_tokens (token, user_id) values ($1, $2)', [refresh_token, user.id]);
    return {
      access_token,
      token_type: 'bearer',
      expires_in: ACCESS_TOKEN_SECONDS,
      expires_at: now + ACCESS_TOKEN_SECONDS,
      refresh_token,
      user: userJson(user),
    };
  }

  function bearerUser(req: IncomingMessage): string | null {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const claims = token ? verifyJwt(token, secret) : null;
    return claims && typeof claims.sub === 'string' ? claims.sub : null;
  }

  async function findUserByEmail(email: string) {
    const r = await db.query<UserRow & { encrypted_password: string }>(
      'select id, email, created_at, encrypted_password from auth.users where lower(email) = lower($1)',
      [email],
    );
    return r.rows[0];
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    try {
      if (req.method === 'OPTIONS') return send(res, 204);

      if (url.pathname === '/' && req.method === 'GET') {
        return send(res, 200, { name: 'The Guildhouse local backend', ok: true });
      }

      // --- Auth --------------------------------------------------------------
      if (url.pathname === '/auth/v1/signup' && req.method === 'POST') {
        const { email, password } = (await readJson(req)) as { email?: string; password?: string };
        if (!email || !password) return authError(res, 400, 'validation_failed', 'Email and password are required');
        if (password.length < 6) return authError(res, 422, 'weak_password', 'Password should be at least 6 characters.');
        if (await findUserByEmail(email)) return authError(res, 422, 'user_already_exists', 'User already registered');
        const id = randomUUID();
        await db.query('insert into auth.users (id, email, encrypted_password) values ($1, $2, $3)', [
          id,
          email.trim(),
          hashPassword(password),
        ]);
        const user = (await findUserByEmail(email))!;
        return send(res, 200, await issueSession(user));
      }

      if (url.pathname === '/auth/v1/token' && req.method === 'POST') {
        const grant = url.searchParams.get('grant_type');
        const body = await readJson(req);
        if (grant === 'password') {
          const user = await findUserByEmail(String(body.email ?? ''));
          if (!user || !checkPassword(String(body.password ?? ''), user.encrypted_password)) {
            return authError(res, 400, 'invalid_credentials', 'Invalid login credentials');
          }
          return send(res, 200, await issueSession(user));
        }
        if (grant === 'refresh_token') {
          const token = String(body.refresh_token ?? '');
          const row = (
            await db.query<{ user_id: string }>('delete from local_meta.refresh_tokens where token = $1 returning user_id', [token])
          ).rows[0];
          if (!row) return authError(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
          const user = (await db.query<UserRow>('select id, email, created_at from auth.users where id = $1', [row.user_id]))
            .rows[0];
          if (!user) return authError(res, 400, 'user_not_found', 'User not found');
          return send(res, 200, await issueSession(user));
        }
        return authError(res, 400, 'unsupported_grant_type', 'Unsupported grant type');
      }

      if (url.pathname === '/auth/v1/user' && req.method === 'GET') {
        const uid = bearerUser(req);
        if (!uid) return authError(res, 401, 'bad_jwt', 'invalid JWT');
        const user = (await db.query<UserRow>('select id, email, created_at from auth.users where id = $1', [uid])).rows[0];
        if (!user) return authError(res, 404, 'user_not_found', 'User not found');
        return send(res, 200, userJson(user));
      }

      if (url.pathname === '/auth/v1/logout' && req.method === 'POST') {
        const uid = bearerUser(req);
        if (uid) await db.query('delete from local_meta.refresh_tokens where user_id = $1', [uid]);
        return send(res, 204);
      }

      // --- RPC ---------------------------------------------------------------
      const rpcMatch = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_][a-z0-9_]*)$/);
      if (rpcMatch && req.method === 'POST') {
        const uid = bearerUser(req);
        const args = await readJson(req);
        try {
          const result = await callRpc(db, uid, rpcMatch[1]!, args);
          return send(res, 200, result ?? null);
        } catch (e) {
          if (e instanceof GameRpcError) {
            const status = e.payload.code === 'PGRST202' ? 404 : e.payload.code === '42501' ? (uid ? 403 : 401) : 400;
            return send(res, status, e.payload);
          }
          throw e;
        }
      }

      // --- Development only --------------------------------------------------
      // Moves the player's running activity (and contract board) into the past.
      if (url.pathname === '/local/v1/fast-forward' && req.method === 'POST') {
        const uid = bearerUser(req);
        if (!uid) return authError(res, 401, 'bad_jwt', 'invalid JWT');
        const seconds = Math.max(0, Math.min(Number((await readJson(req)).seconds ?? 3600), 7 * 86400));
        await db.query(
          `update public.activities a
              set started_at = a.started_at - make_interval(secs => $2), ends_at = a.ends_at - make_interval(secs => $2)
             from public.characters c
            where c.id = a.character_id and c.account_id = $1 and a.status = 'running'`,
          [uid, seconds],
        );
        await db.query(
          `update public.contracts k set posted_at = k.posted_at - make_interval(secs => $2)
             from public.characters c
            where c.id = k.character_id and c.account_id = $1 and k.status = 'open'`,
          [uid, seconds],
        );
        return send(res, 200, { ok: true, seconds });
      }

      return send(res, 404, { message: `Not found: ${req.method} ${url.pathname}` });
    } catch (e) {
      console.error(e);
      return send(res, 500, { message: (e as Error).message });
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    const lan = Object.values(networkInterfaces())
      .flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal)
      .map((i) => i!.address);
    console.log(`\nThe Guildhouse local backend is running.`);
    console.log(`  Data:      ${DATA_DIR}${existsSync(DATA_DIR) ? '' : ' (new)'}`);
    console.log(`  Browser:   http://localhost:${PORT}`);
    for (const ip of lan) console.log(`  Phone:     http://${ip}:${PORT}   (same Wi-Fi)`);
    console.log(`\nIn .env use:`);
    console.log(`  EXPO_PUBLIC_SUPABASE_URL=http://${lan[0] ?? 'localhost'}:${PORT}`);
    console.log(`  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${PUBLISHABLE_KEY}`);
    console.log(`  EXPO_PUBLIC_LOCAL_BACKEND=true\n`);
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
