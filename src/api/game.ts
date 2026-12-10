/**
 * The game API: one typed function per server function. Screens use these
 * through the hooks in src/state/game.ts rather than calling them directly.
 */
import { z } from 'zod';

import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { GameError, toGameError } from './errors';
import {
  ChronicleEntrySchema,
  ClaimResultSchema,
  ContractResultSchema,
  GameStateSchema,
  type Portrait,
} from './schemas';

async function call<T extends z.ZodType>(fn: string, args: Record<string, unknown>, schema: T): Promise<z.infer<T>> {
  let data: unknown;
  try {
    const res = await supabase.rpc(fn, args);
    if (res.error) throw res.error;
    data = res.data;
  } catch (e) {
    throw toGameError(e);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    console.warn(`Unexpected response from ${fn}`, parsed.error.issues);
    throw new GameError('BAD_RESPONSE', `${fn}: ${parsed.error.issues[0]?.message ?? 'invalid'}`);
  }
  return parsed.data;
}

const WithResult = <R extends z.ZodType>(result: R) => z.object({ result, state: GameStateSchema });

export const api = {
  getState: () => call('get_state', {}, GameStateSchema),

  createCharacter: (name: string, portrait: Portrait, primaryPath: string, secondaryPath: string) =>
    call(
      'create_character',
      { p_name: name, p_portrait: portrait, p_primary_path: primaryPath, p_secondary_path: secondaryPath },
      GameStateSchema,
    ),

  /** First choice for characters from before paths, or a free change in the first days. */
  choosePath: (primaryPath: string, secondaryPath: string) =>
    call('choose_path', { p_primary_path: primaryPath, p_secondary_path: secondaryPath }, GameStateSchema),

  /** Gathering: pass durationSeconds. Crafting: pass quantity. */
  startActivity: (actionId: string, opts: { durationSeconds?: number; quantity?: number }) =>
    call(
      'start_activity',
      { p_action_id: actionId, p_duration_seconds: opts.durationSeconds ?? null, p_quantity: opts.quantity ?? null },
      GameStateSchema,
    ),

  claimActivity: (activityId: string) =>
    call('claim_activity', { p_activity_id: activityId }, WithResult(ClaimResultSchema)),

  equipTool: (instanceId: string) => call('equip_tool', { p_instance_id: instanceId }, GameStateSchema),

  fulfilContract: (contractId: string) =>
    call('fulfil_contract', { p_contract_id: contractId }, WithResult(ContractResultSchema)),

  setAsideContract: (contractId: string) => call('set_aside_contract', { p_contract_id: contractId }, GameStateSchema),

  chooseWords: (templateId: string | null) => call('choose_words', { p_template_id: templateId }, GameStateSchema),

  /** Hides the character's titles from other players (or shows them again). */
  setTitlesHidden: (hidden: boolean) => call('set_titles_hidden', { p_hidden: hidden }, GameStateSchema),

  getChronicle: (beforeSeq: number | null, limit = 40) =>
    call('get_chronicle', { p_before_seq: beforeSeq, p_limit: limit }, z.array(ChronicleEntrySchema)),

  /** Local backend only (npm run local): moves the running activity into the past. */
  fastForward: async (seconds: number) => {
    if (!env.localBackend) throw new GameError('UNKNOWN', 'Fast-forward only exists on the local backend');
    const { data } = await supabase.auth.getSession();
    const res = await fetch(`${env.supabaseUrl}/local/v1/fast-forward`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
      body: JSON.stringify({ seconds }),
    });
    if (!res.ok) throw new GameError('NETWORK', `fast-forward failed: ${res.status}`);
  },
};
