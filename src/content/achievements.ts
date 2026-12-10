import { PATHS, RANKS } from './paths';
import { SKILLS } from './skills';
import type { AchievementDef, Condition, PathId, RankId, Rarity, SkillId } from './types';

const counter = (key: string, gte: number): Condition => ({ type: 'counter', key, gte });

const SKILL_MILESTONES: [number, Rarity][] = [
  [5, 'common'],
  [10, 'common'],
  [20, 'uncommon'],
  [30, 'uncommon'],
  [50, 'rare'],
  [75, 'epic'],
  [99, 'legendary'],
];

// With mastery limits the highest total level is 99 + 60 + 4 × 40 = 319 (six skills), so the
// old 400 and 500 milestones are gone (removed from existing databases by the paths migration).
const TOTAL_MILESTONES: [number, Rarity][] = [
  [25, 'common'],
  [50, 'common'],
  [100, 'uncommon'],
  [150, 'uncommon'],
  [200, 'rare'],
  [250, 'epic'],
  [300, 'legendary'],
];

const RANK_RARITY: Record<RankId, Rarity> = {
  novice: 'common',
  apprentice: 'common',
  craftsman: 'uncommon',
  expert: 'rare',
  master: 'epic',
  grandmaster: 'epic',
  legendary: 'legendary',
};

const VOLUME: [number, Rarity][] = [
  [100, 'common'],
  [1000, 'uncommon'],
  [10000, 'rare'],
];

export const skillAchievementId = (skill: SkillId, level: number) => `skill_${skill}_${level}`;

const skillMilestones: AchievementDef[] = SKILLS.flatMap((s) =>
  SKILL_MILESTONES.map(
    ([level, rarity], i): AchievementDef => ({
      id: skillAchievementId(s.id, level),
      category: 'skill',
      rarity,
      conditions: { type: 'skill_level', skill: s.id, gte: level },
      title: { key: 'achievements.skill_level', params: { skill: s.id, level } },
      icon: s.icon,
      sortOrder: 1000 + s.sortOrder * 100 + i,
    }),
  ),
);

export const pathRankAchievementId = (path: PathId, rank: RankId) => `path_${path}_${rank}`;

/**
 * Retired: the first rank ladder ("Apprentice Blacksmith" and up, primary profession only), used
 * for a few hours on 10 December 2026 before profession titles (titles.ts) replaced it. Kept so
 * that anyone who earned one still sees it; never awarded again.
 */
const pathRanks: AchievementDef[] = PATHS.filter((p) => p.skillId).flatMap((p) =>
  RANKS.filter((r) => r.minLevel > 1).map(
    (r, i): AchievementDef => ({
      id: pathRankAchievementId(p.id, r.id),
      category: 'path',
      rarity: RANK_RARITY[r.id],
      conditions: { all: [{ type: 'path', path: p.id }, { type: 'skill_level', skill: p.skillId!, gte: r.minLevel }] },
      title: { key: 'achievements.path_rank', params: { rank: r.id, path: p.id } },
      icon: p.icon,
      sortOrder: 500 + p.sortOrder * 10 + i,
      retired: true,
    }),
  ),
);

const totalMilestones: AchievementDef[] = TOTAL_MILESTONES.map(([level, rarity], i) => ({
  id: `total_level_${level}`,
  category: 'total',
  rarity,
  conditions: { type: 'total_level', gte: level },
  title: { key: 'achievements.total_level', params: { level } },
  icon: 'star-four-points-outline',
  sortOrder: 2000 + i,
}));

const hauls: AchievementDef[] = (
  [
    ['woodcutting', 'gathered_skill:woodcutting', 'achievements.haul_woodcutting', 'pine-tree'],
    ['mining', 'gathered_skill:mining', 'achievements.haul_mining', 'pickaxe'],
    ['herbalism', 'gathered_skill:herbalism', 'achievements.haul_herbalism', 'sprout'],
    ['fish', 'gathered_category:fish', 'achievements.fish_caught', 'fish'],
    ['discoveries', 'successes:exploration', 'achievements.discoveries', 'compass-outline'],
  ] as const
).flatMap(([name, key, textKey, icon], g) =>
  VOLUME.map(
    ([count, rarity], i): AchievementDef => ({
      id: `${name}_${count}`,
      category: 'gathering',
      rarity,
      conditions: counter(key, count),
      title: { key: textKey, params: { count } },
      icon,
      sortOrder: 3000 + g * 10 + i,
    }),
  ),
);

const CURIOS = ['carved_bird', 'rusted_brooch', 'ancient_arrowhead', 'cracked_signet', 'silver_locket'];

const fixed = (
  id: string,
  category: AchievementDef['category'],
  rarity: Rarity,
  conditions: Condition,
  icon: string,
  sortOrder: number,
): AchievementDef => ({ id, category, rarity, conditions, title: { key: `achievements.${id}` }, icon, sortOrder });

export const ACHIEVEMENTS: AchievementDef[] = [
  fixed('arrived', 'arrival', 'common', counter('arrived', 1), 'flag-variant-outline', 1),
  fixed('chose_path', 'path', 'common', counter('paths_chosen', 1), 'arrow-decision-outline', 2),
  ...pathRanks,
  ...skillMilestones,
  ...totalMilestones,
  ...hauls,
  // Discoveries
  fixed('first_old_boot', 'discovery', 'common', counter('gathered:old_boot', 1), 'shoe-formal', 4001),
  fixed('old_boots_20', 'discovery', 'uncommon', counter('gathered:old_boot', 20), 'shoe-formal', 4002),
  fixed('golden_riverfish', 'discovery', 'epic', counter('gathered:golden_riverfish', 1), 'fish', 4003),
  fixed('moonpetal', 'discovery', 'rare', counter('gathered:moonpetal', 1), 'flower-tulip', 4004),
  fixed('first_curio', 'discovery', 'uncommon', counter('gathered_category:curio', 1), 'bird', 4005),
  fixed('curio_collector', 'discovery', 'epic', { all: CURIOS.map((c) => counter(`gathered:${c}`, 1)) }, 'treasure-chest', 4006),
  fixed('map_fragments_25', 'discovery', 'uncommon', counter('gathered:map_fragment', 25), 'map-outline', 4007),
  // Specialist finds (only specialist work turns these up)
  fixed('first_heartwood', 'discovery', 'rare', counter('gathered:heartwood', 1), 'tree-outline', 4008),
  fixed('first_garnet', 'discovery', 'rare', counter('gathered:rough_garnet', 1), 'diamond-outline', 4009),
  // Crafting
  fixed('first_iron_bar', 'crafting', 'common', counter('crafted:iron_bar', 1), 'gold', 5001),
  fixed('first_tool', 'crafting', 'common', counter('crafted_category:tool', 1), 'hammer', 5002),
  fixed(
    'first_steel_tool',
    'crafting',
    'uncommon',
    { any: ['steel_axe', 'steel_pickaxe', 'steel_rod', 'steel_sickle'].map((t) => counter(`crafted:${t}`, 1)) },
    'hammer-wrench',
    5003,
  ),
  fixed('iron_bars_100', 'crafting', 'uncommon', counter('crafted:iron_bar', 100), 'gold', 5004),
  fixed('steel_bars_100', 'crafting', 'rare', counter('crafted:steel_bar', 100), 'gold', 5005),
  fixed(
    'first_fine_tool',
    'crafting',
    'rare',
    { any: ['fine_axe', 'fine_pickaxe', 'fine_rod', 'fine_sickle'].map((t) => counter(`crafted:${t}`, 1)) },
    'medal-outline',
    5006,
  ),
  // Contracts
  fixed('first_contract', 'contracts', 'common', counter('contracts_fulfilled', 1), 'script-text-outline', 6001),
  fixed('contracts_10', 'contracts', 'uncommon', counter('contracts_fulfilled', 10), 'script-text-outline', 6002),
  fixed('contracts_50', 'contracts', 'rare', counter('contracts_fulfilled', 50), 'script-text-outline', 6003),
  fixed('scarecrow', 'contracts', 'common', counter('contracts:boot_for_the_scarecrow', 1), 'shoe-formal', 6004),
];
