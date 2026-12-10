/**
 * Game errors come from the server as SQLSTATE P0001 with a CODE as the
 * message (for example LEVEL_TOO_LOW). Everything else becomes NETWORK or
 * UNKNOWN. Screens show `t(\`errors.${code}\`)`.
 */
export const GAME_ERROR_CODES = [
  'NOT_SIGNED_IN',
  'NO_CHARACTER',
  'CHARACTER_EXISTS',
  'BAD_NAME',
  'BAD_PORTRAIT',
  'ACTIVITY_RUNNING',
  'UNKNOWN_ACTION',
  'WRONG_REGION',
  'LEVEL_TOO_LOW',
  'BAD_DURATION',
  'NO_TOOL',
  'BAD_QUANTITY',
  'TOO_LONG',
  'NOT_ENOUGH_ITEMS',
  'NOT_FOUND',
  'NOT_A_TOOL',
  'CONTRACT_CLOSED',
  'TOO_SOON',
  'WORDS_NOT_EARNED',
  'PATH_REQUIRED',
  'UNKNOWN_PATH',
  'PATH_NOT_OPEN',
  'SAME_PATHS',
  'PATH_LOCKED',
  'SPECIALIST_ONLY',
  'OVER_CAP',
  'NETWORK',
  'BAD_RESPONSE',
  'UNKNOWN',
] as const;

export type GameErrorCode = (typeof GAME_ERROR_CODES)[number];

export class GameError extends Error {
  constructor(
    public readonly code: GameErrorCode,
    public readonly detail?: string,
  ) {
    super(code);
    this.name = 'GameError';
  }
}

interface PostgrestLikeError {
  code?: string;
  message?: string;
  details?: string | null;
}

export function toGameError(error: unknown): GameError {
  if (error instanceof GameError) return error;
  const e = (error ?? {}) as PostgrestLikeError;
  if (e.code === 'P0001' && e.message && (GAME_ERROR_CODES as readonly string[]).includes(e.message)) {
    return new GameError(e.message as GameErrorCode, e.details ?? undefined);
  }
  if (e.code === '42501') return new GameError('NOT_SIGNED_IN');
  const message = e.message ?? String(error);
  if (/network|fetch|Failed to fetch|timed out/i.test(message)) return new GameError('NETWORK', message);
  return new GameError('UNKNOWN', message);
}
