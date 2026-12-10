import { PATHS } from './paths';
import type { PathId, TitleDef, TitleRarity } from './types';

/**
 * Titles (Profession Title System, 10 December 2026; for GDD 0.2).
 *
 * "A profession title tells people what you have mastered. A historical title tells people why you
 * should be remembered."
 *
 * Profession titles: every profession has a title at each of these 15 milestones. A character
 * holds a title from its level until the next milestone (the level 10 title applies from 10 to
 * 19), always by the skill's *active* level. Limits still apply: a general skill stops at 40 and a
 * secondary specialisation at 60, and only a primary profession earns titles above
 * CONFIG.titles.primaryOnlyAbove (60). The server decides and records every title
 * (game_private.evaluate_titles); names are `titles.<id>` in src/i18n.
 */
export const TITLE_MILESTONES = [1, 10, 20, 30, 40, 50, 60, 65, 70, 75, 80, 85, 90, 95, 99] as const;

/** Title rarity by level: each band runs from its level up to the next band. */
export const TITLE_RARITY_BANDS: readonly [number, TitleRarity][] = [
  [1, 'common'],
  [20, 'uncommon'],
  [40, 'rare'],
  [60, 'epic'],
  [80, 'legendary'],
  [90, 'mythic'],
  [99, 'ascendant'],
];

export function titleRarityFor(level: number): TitleRarity {
  let rarity: TitleRarity = TITLE_RARITY_BANDS[0]![1];
  for (const [from, r] of TITLE_RARITY_BANDS) if (level >= from) rarity = r;
  return rarity;
}

export const professionTitleId = (path: PathId, level: number) => `${path}_${level}`;

/**
 * All ten professions' titles are stored; only those of professions that can be chosen now are
 * enabled. Merchant's open with App 0.2, Scholar's with 0.3, Diplomat's with 0.4, Warrior's with 0.5.
 */
const professionTitles: TitleDef[] = PATHS.flatMap((p) =>
  TITLE_MILESTONES.map(
    (level, i): TitleDef => ({
      id: professionTitleId(p.id, level),
      category: 'profession',
      pathId: p.id,
      minLevel: level,
      rarity: titleRarityFor(level),
      introducedIn: p.opensIn ?? '0.1',
      enabled: p.skillId !== null,
      conditions: null,
      worldFirst: false,
      sortOrder: p.sortOrder * 100 + i,
    }),
  ),
);

/**
 * Historical titles: for extraordinary deeds, proven by the server, not for levels. A first-ever
 * title is claimed atomically by one character per world, and only in a persistent world
 * (CONFIG.worldPersistent). Later ones (The First Pioneer, The Unlikely Victor, The Last King, The
 * Keeper of the Banner, The Twice-Founded, The Ancient Founder) need systems from 0.2 to 0.8 and
 * are listed in docs/decisions.md.
 */
const historicalTitles: TitleDef[] = [
  {
    id: 'first_forgemaster',
    category: 'historical',
    pathId: null,
    minLevel: null,
    rarity: 'ascendant',
    introducedIn: '0.1',
    enabled: true,
    conditions: { type: 'skill_level', skill: 'smithing', gte: 99 },
    worldFirst: true,
    sortOrder: 5001,
  },
];

export const TITLES: TitleDef[] = [...professionTitles, ...historicalTitles];
