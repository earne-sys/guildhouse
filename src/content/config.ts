import type { GameConfig } from './types';

export const CONFIG: GameConfig = {
  /** Eldervale is the GDD's provisional continent; "-1" is the first world instance. */
  worldId: 'eldervale-1',
  startingRegion: 'greenlands',
  // 15 min, 30 min, 1 h, 2 h, 4 h, 8 h and 10 h (an overnight task from 22:00 to 08:00)
  activityDurations: [900, 1800, 3600, 7200, 14400, 28800, 36000],
  maxActivitySeconds: 36000,
  contractSlots: 3,
  contractSetAsideAfterSeconds: 7200,
  // GDD ch. 2: "an ordinary traveller with a few coins, basic tools and no reputation"
  startingCoins: 25,
  startingTools: ['worn_axe', 'worn_pickaxe', 'worn_rod', 'worn_sickle'],
  portraitOptions: { skin: 6, hair: 7, hairColor: 7, beard: 5, cloak: 6 },
  // Specialisation (Burak's design, 10 December 2026): primary profession 99, secondary
  // specialisation 60, every other skill 40. A new path can be changed freely for 7 days
  // ("The Calling", first stage).
  mastery: { primary: 99, secondary: 60, general: 40, freeChangeSeconds: 7 * 24 * 3600 },
  // Profession Title System (10 December 2026): only a primary profession earns titles above 60.
  titles: { primaryOnlyAbove: 60 },
  // The prototype's world can be wiped, so it awards no first-ever titles.
  worldPersistent: false,
};
