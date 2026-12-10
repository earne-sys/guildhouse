/**
 * The API contract between the app and the server (supabase/migrations/*_game_rules.sql).
 * Every response is validated here, so a mismatch shows up as a clear error
 * instead of a crash three screens later.
 */
import { z } from 'zod';

const count = z.record(z.string(), z.number());

export const PortraitSchema = z.object({
  skin: z.number().int(),
  hair: z.number().int(),
  hairColor: z.number().int(),
  beard: z.number().int(),
  cloak: z.number().int(),
});
export type Portrait = z.infer<typeof PortraitSchema>;

export const CharacterSchema = z.object({
  id: z.string(),
  name: z.string(),
  portrait: PortraitSchema,
  region_id: z.string(),
  created_at: z.string(),
  day: z.number().int(),
  chosen_words: z.string().nullable(),
  /** The path (profession) and secondary specialisation. null only for characters from before paths. */
  primary_path: z.string().nullable(),
  secondary_path: z.string().nullable(),
  path_chosen_at: z.string().nullable(),
  /** Until this moment the paths may be changed freely. */
  path_free_until: z.string().nullable(),
  dynasty_id: z.string(),
  generation: z.number().int(),
  /** The active profession rank: the primary profession's current title (null before a path). */
  title: z.string().nullable(),
  titles_hidden: z.boolean(),
});

export const SkillStateSchema = z.object({
  id: z.string(),
  level: z.number().int(),
  xp: z.number(),
  level_xp: z.number(),
  /** null at the character's limit for this skill */
  next_level_xp: z.number().nullable(),
  /** What the skill is to this character; it sets the limit (cap). */
  role: z.enum(['primary', 'secondary', 'general', 'unassigned']),
  cap: z.number().int(),
  /** Experience above the current limit, kept from an earlier path. */
  archived_xp: z.number(),
  /** The current profession title for this skill, from its active level. */
  title: z.string().nullable(),
});
export type SkillState = z.infer<typeof SkillStateSchema>;

export const ToolOriginSchema = z.object({
  kind: z.string(),
  by: z.string().optional(),
  by_name: z.string().optional(),
  activity: z.string().optional(),
  region: z.string().optional(),
});

export const ToolSchema = z.object({
  id: z.string(),
  item_id: z.string(),
  created_at: z.string(),
  origin: ToolOriginSchema,
  equipped: z.boolean(),
});
export type Tool = z.infer<typeof ToolSchema>;

export const ActivitySchema = z.object({
  id: z.string(),
  action_id: z.string(),
  started_at: z.string(),
  ends_at: z.string(),
  planned_count: z.number().int().nullable(),
  snapshot: z.object({
    kind: z.enum(['gather', 'craft']),
    level: z.number(),
    success: z.number().optional(),
    attempt_seconds: z.number().optional(),
    duration_seconds: z.number().optional(),
    tool_item: z.string().nullable().optional(),
    time_factor: z.number().optional(),
    quantity: z.number().optional(),
    seconds_per_craft: z.number().optional(),
  }),
});
export type Activity = z.infer<typeof ActivitySchema>;

export const ContractSchema = z.object({
  id: z.string(),
  template_id: z.string(),
  posted_at: z.string(),
  /** From this moment the request may be set aside for a new one. */
  set_aside_at: z.string(),
});
export type Contract = z.infer<typeof ContractSchema>;

export const GameStateSchema = z.object({
  server_now: z.string(),
  content_version: z.string().nullable(),
  world_id: z.string().nullable(),
  character: CharacterSchema.nullable(),
  skills: z.array(SkillStateSchema).default([]),
  inventory: count.default({}),
  tools: z.array(ToolSchema).default([]),
  equipment: z.record(z.string(), z.string()).default({}),
  activity: ActivitySchema.nullable().default(null),
  contracts: z.array(ContractSchema).default([]),
  words: z.array(z.object({ id: z.string(), earned_at: z.string() })).default([]),
  achievements: z.array(z.object({ id: z.string(), unlocked_at: z.string() })).default([]),
  counters: count.default({}),
  /** Every title ever earned, kept after a profession change. */
  titles: z.array(z.object({ id: z.string(), unlocked_at: z.string(), level: z.number().nullable() })).default([]),
});
export type GameState = z.infer<typeof GameStateSchema>;

export const ClaimResultSchema = z.object({
  activity_id: z.string(),
  action_id: z.string(),
  kind: z.enum(['gather', 'craft']),
  skill: z.string(),
  started_at: z.string(),
  ended_at: z.string(),
  stopped_early: z.boolean(),
  attempts: z.number(),
  successes: z.number(),
  crafts: z.number(),
  planned_count: z.number().nullable(),
  gained: count,
  consumed: count,
  refunded: count,
  instances: z.array(z.object({ id: z.string(), item_id: z.string() })),
  auto_equipped: z.array(z.object({ slot: z.string(), item_id: z.string(), instance_id: z.string() })),
  finds: z.array(z.object({ item: z.string(), qty: z.number(), first: z.boolean() })),
  xp: z.number(),
  /** Experience beyond the skill's limit, which was not gained (absent in results from before paths). */
  xp_over_cap: z.number().default(0),
  cap: z.number().nullable().default(null),
  level_from: z.number(),
  level_to: z.number(),
  achievements: z.array(z.string()),
  words: z.array(z.string()),
  /** Titles this collection unlocked (absent in results from before titles). */
  titles: z.array(z.string()).default([]),
  event_id: z.string(),
});
export type ClaimResult = z.infer<typeof ClaimResultSchema>;

export const ContractResultSchema = z.object({
  contract_id: z.string(),
  template_id: z.string(),
  delivered: count,
  reward_coins: z.number(),
  achievements: z.array(z.string()),
  words: z.array(z.string()),
  event_id: z.string(),
});
export type ContractResult = z.infer<typeof ContractResultSchema>;

export const ChronicleEntrySchema = z.object({
  id: z.string(),
  seq: z.number(),
  type: z.string(),
  occurred_at: z.string(),
  role: z.string(),
  // The shape of `facts` depends on `type`; see docs/history-model.md.
  facts: z.record(z.string(), z.unknown()),
});
export type ChronicleEntry = z.infer<typeof ChronicleEntrySchema>;
