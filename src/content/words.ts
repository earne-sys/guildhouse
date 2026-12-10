import { pathRankAchievementId, skillAchievementId } from './achievements';
import type { Condition, PathId, RankId, WordsDef, WordsTone } from './types';

const achievement = (id: string): Condition => ({ type: 'achievement', id });

/**
 * Profession-exclusive words: only a character whose primary profession is the path, at that
 * rank, can say these. A Miner with Smithing 20 has earned the skill, not the title.
 */
const pathWords = (
  id: string,
  path: PathId,
  rank: RankId,
  tone: WordsTone,
  rarity: WordsDef['rarity'],
  sortOrder: number,
): WordsDef => ({ id, tone, rarity, conditions: achievement(pathRankAchievementId(path, rank)), sortOrder });

/**
 * Earned Words (GDD ch. 10): lines a character may speak only because of what
 * actually happened to them. The text lives in src/i18n/<lang>.json under
 * `words.<id>`; the server only ever deals in ids.
 */
export const WORDS: WordsDef[] = [
  { id: 'first_chore', tone: 'humble', rarity: 'common', conditions: { type: 'counter', key: 'activities_total', gte: 1 }, sortOrder: 1 },
  {
    id: 'blisters',
    tone: 'humorous',
    rarity: 'common',
    conditions: {
      any: (['woodcutting', 'mining', 'fishing', 'herbalism', 'exploration', 'smithing'] as const).map((s) =>
        achievement(skillAchievementId(s, 5)),
      ),
    },
    sortOrder: 2,
  },
  { id: 'trees_never_complain', tone: 'humorous', rarity: 'common', conditions: achievement('skill_woodcutting_10'), sortOrder: 10 },
  { id: 'honest_stone', tone: 'wise', rarity: 'common', conditions: achievement('skill_mining_10'), sortOrder: 11 },
  { id: 'patience', tone: 'humorous', rarity: 'common', conditions: achievement('skill_fishing_10'), sortOrder: 12 },
  { id: 'showing_off', tone: 'humorous', rarity: 'common', conditions: achievement('skill_herbalism_10'), sortOrder: 13 },
  { id: 'another_road', tone: 'wise', rarity: 'common', conditions: achievement('skill_exploration_10'), sortOrder: 14 },
  { id: 'iron_listens', tone: 'wise', rarity: 'uncommon', conditions: achievement('skill_smithing_20'), sortOrder: 15 },
  { id: 'silence_beneath', tone: 'melancholic', rarity: 'rare', conditions: achievement('skill_mining_30'), sortOrder: 16 },
  { id: 'river_joke', tone: 'humorous', rarity: 'common', conditions: achievement('first_old_boot'), sortOrder: 20 },
  { id: 'footwear', tone: 'humorous', rarity: 'uncommon', conditions: achievement('old_boots_20'), sortOrder: 21 },
  { id: 'river_secrets', tone: 'mysterious', rarity: 'rare', conditions: achievement('fish_1000'), sortOrder: 22 },
  { id: 'golden_fish', tone: 'proud', rarity: 'epic', conditions: achievement('golden_riverfish'), sortOrder: 23 },
  { id: 'older_than_us', tone: 'mysterious', rarity: 'uncommon', conditions: achievement('first_curio'), sortOrder: 24 },
  { id: 'too_good_for_fire', tone: 'mysterious', rarity: 'rare', conditions: achievement('first_heartwood'), sortOrder: 25 },
  { id: 'red_stone', tone: 'mysterious', rarity: 'rare', conditions: achievement('first_garnet'), sortOrder: 26 },
  { id: 'mostly_works', tone: 'humble', rarity: 'common', conditions: achievement('first_tool'), sortOrder: 30 },
  { id: 'chores_done', tone: 'humble', rarity: 'uncommon', conditions: achievement('contracts_10'), sortOrder: 31 },
  { id: 'struck_right', tone: 'proud', rarity: 'rare', conditions: achievement('first_fine_tool'), sortOrder: 32 },
  // Apprentice: the first professional title
  pathWords('anvil_patience', 'blacksmith', 'apprentice', 'wise', 'uncommon', 40),
  pathWords('seam_story', 'miner', 'apprentice', 'humorous', 'uncommon', 41),
  pathWords('trees_by_name', 'woodcutter', 'apprentice', 'humorous', 'uncommon', 42),
  pathWords('river_decides', 'fisherman', 'apprentice', 'wise', 'uncommon', 43),
  pathWords('other_side', 'explorer', 'apprentice', 'proud', 'uncommon', 44),
  pathWords('which_leaf', 'herbalist', 'apprentice', 'wise', 'uncommon', 45),
  // Craftsman
  pathWords('iron_and_time', 'blacksmith', 'craftsman', 'proud', 'rare', 46),
  pathWords('ring_of_the_pick', 'miner', 'craftsman', 'proud', 'rare', 47),
  pathWords('honest_axe', 'woodcutter', 'craftsman', 'wise', 'rare', 48),
  pathWords('fish_and_stories', 'fisherman', 'craftsman', 'humorous', 'rare', 49),
  pathWords('corrected_maps', 'explorer', 'craftsman', 'proud', 'rare', 50),
  pathWords('meadow_and_an_hour', 'herbalist', 'craftsman', 'proud', 'rare', 51),
];
