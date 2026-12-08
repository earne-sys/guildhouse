import { skillAchievementId } from './achievements';
import type { Condition, WordsDef } from './types';

const achievement = (id: string): Condition => ({ type: 'achievement', id });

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
  { id: 'mostly_works', tone: 'humble', rarity: 'common', conditions: achievement('first_tool'), sortOrder: 30 },
  { id: 'chores_done', tone: 'humble', rarity: 'uncommon', conditions: achievement('contracts_10'), sortOrder: 31 },
];
