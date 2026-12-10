import type { PathDef, RankDef } from './types';

/**
 * Paths: the specialisation system (Burak's design, 10 December 2026; for GDD 0.2).
 *
 * Every character chooses a primary profession and one secondary specialisation when they are
 * created. All skills start at level 1, but each can only be mastered so far: up to
 * CONFIG.mastery.primary as the primary profession, .secondary as the secondary specialisation,
 * and .general otherwise. Every character is valuable; none can do everything.
 *
 * Merchant, Scholar, Diplomat and Warrior need skills that don't exist yet (skillId null): they
 * are shown, but can't be chosen until the version that opens them (Burak's roadmap, 10 December
 * 2026): Merchant 0.2 (guild economy and trading), Scholar 0.3 (libraries, research and
 * historical knowledge), Diplomat 0.4 (alliances), Warrior 0.5 (combat and territorial defence).
 */
export const PATHS: PathDef[] = [
  { id: 'blacksmith', skillId: 'smithing', opensIn: null, partner: 'miner', icon: 'anvil', sortOrder: 1 },
  { id: 'miner', skillId: 'mining', opensIn: null, partner: 'blacksmith', icon: 'pickaxe', sortOrder: 2 },
  { id: 'woodcutter', skillId: 'woodcutting', opensIn: null, partner: 'blacksmith', icon: 'axe', sortOrder: 3 },
  { id: 'fisherman', skillId: 'fishing', opensIn: null, partner: 'herbalist', icon: 'fish', sortOrder: 4 },
  { id: 'explorer', skillId: 'exploration', opensIn: null, partner: 'fisherman', icon: 'compass-outline', sortOrder: 5 },
  { id: 'herbalist', skillId: 'herbalism', opensIn: null, partner: 'explorer', icon: 'sprout', sortOrder: 6 },
  { id: 'merchant', skillId: null, opensIn: '0.2', partner: null, icon: 'scale-balance', sortOrder: 7 },
  { id: 'scholar', skillId: null, opensIn: '0.3', partner: null, icon: 'book-open-page-variant', sortOrder: 8 },
  { id: 'diplomat', skillId: null, opensIn: '0.4', partner: null, icon: 'handshake-outline', sortOrder: 9 },
  { id: 'warrior', skillId: null, opensIn: '0.5', partner: null, icon: 'sword-cross', sortOrder: 10 },
];

/**
 * The first rank ladder (10 December 2026), replaced the same day by profession titles
 * (titles.ts). It only names the retired achievements that some characters may hold.
 */
export const RANKS: RankDef[] = [
  { id: 'novice', minLevel: 1 },
  { id: 'apprentice', minLevel: 10 },
  { id: 'craftsman', minLevel: 20 },
  { id: 'expert', minLevel: 40 },
  { id: 'master', minLevel: 60 },
  { id: 'grandmaster', minLevel: 80 },
  { id: 'legendary', minLevel: 99 },
];
