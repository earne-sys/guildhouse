import { ACHIEVEMENTS } from './achievements';
import { ACTIONS } from './actions';
import { CONFIG } from './config';
import { CONTRACTS } from './contracts';
import { ITEMS } from './items';
import { REGIONS, SKILLS } from './skills';
import type {
  AchievementDef,
  ActionDef,
  CraftActionDef,
  GatherActionDef,
  ItemDef,
  SkillDef,
  SkillId,
  WordsDef,
  ContractDef,
} from './types';
import { WORDS } from './words';
import { XP_TABLE } from './xp';

export * from './types';
export { XP_TABLE, levelForXp, XP_CURVE } from './xp';
export { CONTENT_VERSION } from './version';
export { CONFIG } from './config';

export const CONTENT = {
  regions: REGIONS,
  skills: SKILLS,
  items: ITEMS,
  actions: ACTIONS,
  contracts: CONTRACTS,
  achievements: ACHIEVEMENTS,
  words: WORDS,
  config: CONFIG,
  xpTable: XP_TABLE,
} as const;

function indexBy<T extends { id: string }>(rows: readonly T[]): ReadonlyMap<string, T> {
  return new Map(rows.map((r) => [r.id, r]));
}

const itemsById = indexBy(ITEMS);
const actionsById = indexBy(ACTIONS);
const skillsById = indexBy(SKILLS);
const achievementsById = indexBy(ACHIEVEMENTS);
const wordsById = indexBy(WORDS);
const contractsById = indexBy(CONTRACTS);

export const getItem = (id: string): ItemDef | undefined => itemsById.get(id);
export const getAction = (id: string): ActionDef | undefined => actionsById.get(id);
export const getSkill = (id: string): SkillDef | undefined => skillsById.get(id);
export const getAchievement = (id: string): AchievementDef | undefined => achievementsById.get(id);
export const getWords = (id: string): WordsDef | undefined => wordsById.get(id);
export const getContract = (id: string): ContractDef | undefined => contractsById.get(id);

export const actionsForSkill = (skillId: SkillId): ActionDef[] =>
  ACTIONS.filter((a) => a.skillId === skillId).sort((a, b) => a.sortOrder - b.sortOrder);

export const isGather = (a: ActionDef): a is GatherActionDef => a.kind === 'gather';
export const isCraft = (a: ActionDef): a is CraftActionDef => a.kind === 'craft';

// ---------------------------------------------------------------------------
// Preview maths. These mirror the server rules so the app can show estimates,
// but only the server's numbers ever count.
// ---------------------------------------------------------------------------

export function successChance(action: GatherActionDef, level: number): number {
  const { base, perLevel, max } = action.success;
  return Math.min(max, base + perLevel * Math.max(0, level - action.levelReq));
}

export function attemptSeconds(action: GatherActionDef, timeFactor: number): number {
  return action.seconds * timeFactor;
}

export interface GatherEstimate {
  attemptsPerHour: number;
  successesPerHour: number;
  xpPerHour: number;
  /** Expected main items per hour, by item id. */
  itemsPerHour: Record<string, number>;
}

export function estimateGather(action: GatherActionDef, level: number, timeFactor: number): GatherEstimate {
  const attemptsPerHour = 3600 / attemptSeconds(action, timeFactor);
  const successesPerHour = attemptsPerHour * successChance(action, level);
  const mains = action.drops.filter((d) => d.mode === 'main');
  const totalWeight = mains.reduce((s, d) => s + (d.weight ?? 0), 0);
  const itemsPerHour: Record<string, number> = {};
  for (const d of mains) {
    const avgQty = ((d.qtyMin ?? 1) + (d.qtyMax ?? d.qtyMin ?? 1)) / 2;
    itemsPerHour[d.itemId] = (successesPerHour * (d.weight ?? 0) * avgQty) / (totalWeight || 1);
  }
  return { attemptsPerHour, successesPerHour, xpPerHour: successesPerHour * action.xp, itemsPerHour };
}

/** How many crafts the inventory allows, capped by the longest allowed activity. */
export function maxCraftable(action: CraftActionDef, inventory: Record<string, number>): number {
  const byMaterials = Math.min(...action.inputs.map((i) => Math.floor((inventory[i.itemId] ?? 0) / i.qty)));
  const byTime = Math.floor(CONFIG.maxActivitySeconds / action.seconds);
  return Math.max(0, Math.min(byMaterials, byTime));
}
