import { ACHIEVEMENTS } from './achievements';
import { ACTIONS } from './actions';
import { CONFIG } from './config';
import { CONTRACTS } from './contracts';
import { ITEMS } from './items';
import { PATHS, RANKS } from './paths';
import { REGIONS, SKILLS } from './skills';
import { TITLES } from './titles';
import type {
  AchievementDef,
  ActionDef,
  CraftActionDef,
  GatherActionDef,
  ItemDef,
  PathDef,
  PathId,
  SkillDef,
  SkillId,
  SkillRole,
  TitleDef,
  WordsDef,
  ContractDef,
} from './types';
import { WORDS } from './words';
import { XP_TABLE } from './xp';

export * from './types';
export { XP_TABLE, levelForXp, XP_CURVE } from './xp';
export { CONTENT_VERSION } from './version';
export { CONFIG } from './config';
export { professionTitleId, TITLE_MILESTONES, TITLE_RARITY_BANDS, titleRarityFor } from './titles';

export const CONTENT = {
  regions: REGIONS,
  skills: SKILLS,
  paths: PATHS,
  ranks: RANKS,
  titles: TITLES,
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
const pathsById = indexBy(PATHS);
const titlesById = indexBy(TITLES);

export const getItem = (id: string): ItemDef | undefined => itemsById.get(id);
export const getAction = (id: string): ActionDef | undefined => actionsById.get(id);
export const getSkill = (id: string): SkillDef | undefined => skillsById.get(id);
export const getAchievement = (id: string): AchievementDef | undefined => achievementsById.get(id);
export const getWords = (id: string): WordsDef | undefined => wordsById.get(id);
export const getContract = (id: string): ContractDef | undefined => contractsById.get(id);
export const getPath = (id: string): PathDef | undefined => pathsById.get(id);
export const getTitle = (id: string): TitleDef | undefined => titlesById.get(id);

// ---------------------------------------------------------------------------
// Paths and mastery limits. The server enforces these (game_private.skill_role,
// skill_cap); the app uses the same rules to explain them.
// ---------------------------------------------------------------------------

/** Paths a character can choose now, in display order. */
export const playablePaths = (): PathDef[] => PATHS.filter((p) => p.skillId !== null);

/** The path that masters a skill. */
export const pathForSkill = (skillId: string): PathDef | undefined => PATHS.find((p) => p.skillId === skillId);

/** What a skill is to a character with these paths. */
export function roleFor(skillId: string, primary: PathId | string | null, secondary: PathId | string | null): SkillRole {
  if (!primary) return 'unassigned';
  if (getPath(primary)?.skillId === skillId) return 'primary';
  if (secondary && getPath(secondary)?.skillId === skillId) return 'secondary';
  return 'general';
}

/** The highest level a skill can reach in a role. */
export function capFor(role: SkillRole, skillId: string): number {
  const max = getSkill(skillId)?.maxLevel ?? 99;
  const { primary, secondary, general } = CONFIG.mastery;
  const cap = role === 'primary' ? primary : role === 'secondary' ? secondary : role === 'general' ? general : max;
  return Math.min(cap, max);
}

// ---------------------------------------------------------------------------
// Profession titles. The server decides and records them (game_private.title_allowed,
// evaluate_titles); the app uses the same rules to show what comes next.
// ---------------------------------------------------------------------------

/** A profession's titles, lowest first. */
export function titlesForPath(pathId: string): TitleDef[] {
  return TITLES.filter((t) => t.category === 'profession' && t.pathId === pathId).sort((a, b) => a.minLevel! - b.minLevel!);
}

/** The least a skill must be to a character to reach a title at this level. */
export function roleNeededForTitle(skillId: string, minLevel: number): 'general' | 'secondary' | 'primary' {
  if (minLevel > CONFIG.titles.primaryOnlyAbove || minLevel > capFor('secondary', skillId)) return 'primary';
  if (minLevel > capFor('general', skillId)) return 'secondary';
  return 'general';
}

/** Whether a skill in this role can ever reach a title at this level. */
export function roleCanReachTitle(role: SkillRole, skillId: string, minLevel: number): boolean {
  if (role === 'unassigned') return minLevel <= CONFIG.titles.primaryOnlyAbove;
  const rank = { general: 0, secondary: 1, primary: 2 } as const;
  return rank[role] >= rank[roleNeededForTitle(skillId, minLevel)];
}

/** The title after this level in a profession, if there is one. */
export function nextTitleFor(pathId: string, level: number): TitleDef | undefined {
  return titlesForPath(pathId).find((t) => t.enabled && t.minLevel! > level);
}

/** The highest title a skill in this role can reach. */
export function topTitleFor(pathId: string, skillId: string, role: SkillRole): TitleDef | undefined {
  return [...titlesForPath(pathId)].reverse().find((t) => t.enabled && roleCanReachTitle(role, skillId, t.minLevel!));
}

/** Whether a character with this role in the action's skill may do it (see ActionBase.specialist). */
export function canDoSpecialist(action: ActionDef, role: SkillRole): boolean {
  if (!action.specialist) return true;
  return role === 'primary' || (action.specialist === 'any' && role === 'secondary');
}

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
