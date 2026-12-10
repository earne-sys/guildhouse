import type { PathDef, RankDef } from './types';

/**
 * Paths: the specialisation system (Burak's design, 10 December 2026; for GDD 0.2).
 *
 * Every character chooses a primary profession and one secondary specialisation when they are
 * created. All skills start at level 1, but each can only be mastered so far: up to
 * CONFIG.mastery.primary as the primary profession, .secondary as the secondary specialisation,
 * and .general otherwise. Every character is valuable; none can do everything.
 *
 * Warrior, Merchant, Scholar and Diplomat need skills that don't exist yet (skillId null): they
 * are shown, but can't be chosen until a later version adds their skill.
 */
export const PATHS: PathDef[] = [
  { id: 'blacksmith', skillId: 'smithing', partner: 'miner', icon: 'anvil', sortOrder: 1 },
  { id: 'miner', skillId: 'mining', partner: 'blacksmith', icon: 'pickaxe', sortOrder: 2 },
  { id: 'woodcutter', skillId: 'woodcutting', partner: 'blacksmith', icon: 'axe', sortOrder: 3 },
  { id: 'fisherman', skillId: 'fishing', partner: 'herbalist', icon: 'fish', sortOrder: 4 },
  { id: 'explorer', skillId: 'exploration', partner: 'fisherman', icon: 'compass-outline', sortOrder: 5 },
  { id: 'herbalist', skillId: 'herbalism', partner: 'explorer', icon: 'sprout', sortOrder: 6 },
  { id: 'scholar', skillId: null, partner: null, icon: 'book-open-page-variant', sortOrder: 7 },
  { id: 'merchant', skillId: null, partner: null, icon: 'scale-balance', sortOrder: 8 },
  { id: 'diplomat', skillId: null, partner: null, icon: 'handshake-outline', sortOrder: 9 },
  { id: 'warrior', skillId: null, partner: null, icon: 'sword-cross', sortOrder: 10 },
];

/**
 * Professional ranks of a primary profession. Only the primary profession gives a title, so only
 * a dedicated Blacksmith ever becomes a "Grandmaster Blacksmith".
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
