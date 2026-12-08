/**
 * Content types for The Guildhouse.
 *
 * Content is the single source of truth for game data. `npm run content`
 * turns it into `supabase/seed.sql` (what the server uses for its rules) and
 * the app imports it directly (names, icons, previews). Every number here is
 * provisional until GDD 0.3 balances the economy.
 */

export type SkillId = 'woodcutting' | 'mining' | 'fishing' | 'herbalism' | 'exploration' | 'smithing';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythical' | 'historical';

export type ToolSlot = 'axe' | 'pickaxe' | 'rod' | 'sickle';

export type ItemCategory =
  | 'log'
  | 'stone'
  | 'ore'
  | 'fish'
  | 'junk'
  | 'herb'
  | 'currency'
  | 'map'
  | 'curio'
  | 'bar'
  | 'tool';

export type RegionId = 'greenlands';

/** Name of an icon in @expo/vector-icons' MaterialCommunityIcons set. */
export type IconName = string;

export interface RegionDef {
  id: RegionId;
  sortOrder: number;
}

export interface SkillDef {
  id: SkillId;
  kind: 'gathering' | 'crafting';
  sortOrder: number;
  maxLevel: number;
  /** Tool slot used by this skill's gathering actions, if any. */
  toolSlot: ToolSlot | null;
  icon: IconName;
  color: string;
}

export interface ToolStats {
  slot: ToolSlot;
  /** 0 = worn (starter), 1 = iron, 2 = steel. Higher tiers replace lower ones. */
  tier: number;
  /** Multiplies the time per attempt. 0.8 means 20% faster. */
  timeFactor: number;
  /** Skill and level needed to use (equip) the tool. */
  useSkill: SkillId;
  useLevel: number;
}

export interface ItemDef {
  id: string;
  category: ItemCategory;
  stackable: boolean;
  rarity: Rarity;
  /** Reference value in coins, used to balance contract rewards. */
  value: number;
  icon: IconName;
  color: string;
  tool?: ToolStats;
}

export interface DropDef {
  itemId: string;
  /**
   * main:  on each successful attempt exactly one main drop is chosen by weight.
   * bonus: rolled independently on each successful attempt with `chance`.
   */
  mode: 'main' | 'bonus';
  weight?: number;
  chance?: number;
  qtyMin?: number;
  qtyMax?: number;
}

export interface SuccessCurve {
  /** Chance of success at the action's required level. */
  base: number;
  /** Added per level above the requirement. */
  perLevel: number;
  /** Upper bound. */
  max: number;
}

interface ActionBase {
  id: string;
  skillId: SkillId;
  regionId: RegionId;
  levelReq: number;
  /** Seconds per attempt (gather) or per item crafted (craft), before tools. */
  seconds: number;
  /** XP per successful attempt (gather) or per craft. */
  xp: number;
  sortOrder: number;
}

export interface GatherActionDef extends ActionBase {
  kind: 'gather';
  toolSlot: ToolSlot | null;
  success: SuccessCurve;
  drops: DropDef[];
}

export interface CraftActionDef extends ActionBase {
  kind: 'craft';
  inputs: { itemId: string; qty: number }[];
  outputs: { itemId: string; qty: number }[];
}

export type ActionDef = GatherActionDef | CraftActionDef;

/**
 * Conditions are the shared language of achievements and Earned Words. The
 * server evaluates them (game_private.check_condition); the app only uses
 * them to show progress hints.
 */
export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { type: 'skill_level'; skill: SkillId; gte: number }
  | { type: 'total_level'; gte: number }
  | { type: 'counter'; key: string; gte: number }
  | { type: 'achievement'; id: string };

export type AchievementCategory =
  | 'arrival'
  | 'skill'
  | 'total'
  | 'gathering'
  | 'discovery'
  | 'crafting'
  | 'contracts';

/**
 * How an achievement is described. `key` is an i18n key; `params` are filled
 * in by src/content/text.ts (skill ids are translated there).
 */
export interface TextRef {
  key: string;
  params?: Record<string, string | number>;
}

export interface AchievementDef {
  id: string;
  category: AchievementCategory;
  rarity: Rarity;
  conditions: Condition;
  title: TextRef;
  icon: IconName;
  sortOrder: number;
}

export type WordsTone = 'humble' | 'proud' | 'humorous' | 'melancholic' | 'wise' | 'mysterious';

export interface WordsDef {
  id: string;
  tone: WordsTone;
  rarity: Rarity;
  conditions: Condition;
  sortOrder: number;
}

export interface ContractDef {
  id: string;
  /** i18n key suffix under `givers.` */
  giver: string;
  itemId: string;
  qty: number;
  rewardCoins: number;
  /** The skill that produces the requested item, and the level needed. */
  skillId: SkillId;
  minLevel: number;
  weight: number;
}

export interface PortraitOptions {
  skin: number;
  hair: number;
  hairColor: number;
  beard: number;
  cloak: number;
}

export interface GameConfig {
  worldId: string;
  startingRegion: RegionId;
  /** Durations a player can choose for gathering, in seconds. */
  activityDurations: number[];
  /** Hard cap for any single activity, gathering or crafting. */
  maxActivitySeconds: number;
  contractSlots: number;
  contractSetAsideAfterSeconds: number;
  startingCoins: number;
  startingTools: string[];
  portraitOptions: PortraitOptions;
}
