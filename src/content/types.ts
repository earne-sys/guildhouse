/**
 * Content types for The Guildhouse.
 *
 * Content is the single source of truth for game data. `npm run content`
 * turns it into `supabase/seed.sql` (what the server uses for its rules) and
 * the app imports it directly (names, icons, previews). Every number here is
 * provisional until GDD 0.3 balances the economy.
 */

export type SkillId = 'woodcutting' | 'mining' | 'fishing' | 'herbalism' | 'exploration' | 'smithing';

/**
 * A path is a profession a character chooses (Burak's specialisation design, 10 December 2026;
 * for GDD 0.2). The six App 0.1 paths each master one existing skill; the other four arrive with
 * their skills later.
 */
export type PathId =
  | 'blacksmith'
  | 'miner'
  | 'woodcutter'
  | 'fisherman'
  | 'explorer'
  | 'herbalist'
  | 'warrior'
  | 'merchant'
  | 'scholar'
  | 'diplomat';

/** What a skill is to a character: their primary profession, secondary specialisation, or neither. */
export type SkillRole = 'primary' | 'secondary' | 'general' | 'unassigned';

export type RankId = 'novice' | 'apprentice' | 'craftsman' | 'expert' | 'master' | 'grandmaster' | 'legendary';

/**
 * Titles (Profession Title System, 10 December 2026). Profession titles come from active skill
 * levels; historical titles from verified deeds; political titles from appointments (later).
 * A title never grants authority, command or territory: those come from appointments.
 */
export type TitleCategory = 'profession' | 'historical' | 'political';

export type TitleRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic' | 'ascendant';

export interface TitleDef {
  /** Stable id; the name is `titles.<id>` in src/i18n. */
  id: string;
  category: TitleCategory;
  /** Profession titles: the profession (path) and the level from which the title applies. */
  pathId: PathId | null;
  minLevel: number | null;
  rarity: TitleRarity;
  /** The app version that introduces the title, e.g. '0.1'. */
  introducedIn: string;
  /** Only enabled titles can be earned. */
  enabled: boolean;
  /** Historical titles: what must have happened. */
  conditions: Condition | null;
  /** Only the first character in a (persistent) world can hold it. */
  worldFirst: boolean;
  sortOrder: number;
}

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
  | 'gem'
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

export interface PathDef {
  id: PathId;
  /** The skill this path masters, or null while that skill isn't in the game yet (not playable). */
  skillId: SkillId | null;
  /** For a path that isn't playable yet: the app version that opens it ('0.2'). */
  opensIn: string | null;
  /** Suggested secondary specialisation when this path is chosen. */
  partner: PathId | null;
  icon: IconName;
  sortOrder: number;
}

/** Professional ranks of a primary profession, by level (the "Apprentice" in "Apprentice Blacksmith"). */
export interface RankDef {
  id: RankId;
  minLevel: number;
}

export interface ToolStats {
  slot: ToolSlot;
  /** 0 = worn (starter), 1 = iron, 2 = steel, 3 = fine steel. Higher tiers replace lower ones. */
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
  /**
   * Specialist work: 'primary' needs this skill as the character's primary profession; 'any'
   * also allows it as their secondary specialisation. Absent: open to everyone.
   */
  specialist?: 'primary' | 'any';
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
  | { type: 'achievement'; id: string }
  /** The character follows this path: as primary profession, or (role 'any') primary or secondary. */
  | { type: 'path'; path: PathId; role?: 'primary' | 'any' };

export type AchievementCategory =
  | 'arrival'
  | 'path'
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
  /** No longer awarded; kept so that characters who earned it still see it. */
  retired?: boolean;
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
  /**
   * Mastery limits: the highest level a skill can reach as the character's primary profession,
   * secondary specialisation or a general skill, and how long after choosing a path it can be
   * changed freely (the first stage of "The Calling").
   */
  mastery: { primary: number; secondary: number; general: number; freeChangeSeconds: number };
  /** Profession titles above this level need the skill as the primary profession. */
  titles: { primaryOnlyAbove: number };
  /**
   * A persistent world is never reset. Only such a world awards first-ever titles ("The First
   * Forgemaster"); prototype and test worlds don't.
   */
  worldPersistent: boolean;
}
