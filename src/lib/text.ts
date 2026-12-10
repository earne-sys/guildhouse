/**
 * Display text for game ids. The server only ever sends ids and numbers; the
 * app turns them into words in the player's language (GDD ch. 28).
 */
import type { ChronicleEntry } from '@/api/schemas';
import { getAchievement, getPath, getTitle, type Rarity, type TitleRarity, type WordsTone } from '@/content';
import i18n from '@/i18n';

import { formatNumber } from './format';

const t = (key: string, params?: Record<string, unknown>) => i18n.t(key, { defaultValue: key, ...params });

export const itemName = (id: string) => t(`items.${id}.name`, { defaultValue: id });
export const itemDesc = (id: string) => t(`items.${id}.desc`, { defaultValue: '' });
export const skillName = (id: string) => t(`skills.${id}.name`, { defaultValue: id });
export const skillDesc = (id: string) => t(`skills.${id}.desc`, { defaultValue: '' });
export const actionName = (id: string) => t(`actions.${id}.name`, { defaultValue: id });
export const actionPlace = (id: string) => t(`actions.${id}.place`, { defaultValue: '' });
export const regionName = (id: string) => t(`regions.${id}.name`, { defaultValue: id });
export const wordsText = (id: string) => t(`words.${id}`, { defaultValue: id });
export const toneName = (tone: WordsTone) => t(`tones.${tone}`);
export const rarityName = (rarity: Rarity) => t(`rarity.${rarity}`);
export const giverName = (giver: string) => t(`givers.${giver}`, { defaultValue: giver });
export const contractTitle = (id: string) => t(`contracts.${id}.title`, { defaultValue: id });
export const contractText = (id: string) => t(`contracts.${id}.text`, { defaultValue: '' });
export const pathName = (id: string) => t(`paths.${id}.name`, { defaultValue: id });
export const pathTitle = (id: string) => t(`paths.${id}.title`, { defaultValue: id });
export const pathFocus = (id: string) => t(`paths.${id}.focus`, { defaultValue: '' });
export const pathPitch = (id: string) => t(`paths.${id}.pitch`, { defaultValue: '' });
export const pathPerk = (id: string) => t(`paths.${id}.perk`, { defaultValue: '' });
export const rankName = (id: string) => t(`ranks.${id}`, { defaultValue: id });
export const titleName = (id: string) => t(`titles.${id}`, { defaultValue: id });
export const titleRarityName = (rarity: TitleRarity) => t(`titleRarity.${rarity}`);

export function achievementTitle(id: string): string {
  const def = getAchievement(id);
  if (!def) return id;
  const params: Record<string, unknown> = { ...def.title.params };
  if (typeof params.skill === 'string') params.skill = skillName(params.skill);
  if (typeof params.rank === 'string') params.rank = rankName(params.rank);
  if (typeof params.path === 'string') params.path = pathName(params.path);
  if (typeof params.count === 'number') params.count = formatNumber(params.count);
  return t(def.title.key, params);
}

/** One line of a character's chronicle. Shapes of `facts` are in docs/history-model.md. */
export function chronicleText(entry: ChronicleEntry): string {
  const f = entry.facts as Record<string, string | number | boolean | undefined>;
  const s = (v: unknown) => String(v ?? '');
  switch (entry.type) {
    case 'character.arrived':
      return t('chronicle.arrived', { region: regionName(s(f.region)) });
    case 'achievement.unlocked':
      return t('chronicle.achievement', { title: achievementTitle(s(f.achievement)) });
    case 'words.earned':
      return t('chronicle.words', { text: wordsText(s(f.words)) });
    case 'item.found':
      return t(f.first ? 'chronicle.foundFirst' : 'chronicle.found', {
        item: itemName(s(f.item)),
        qty: formatNumber(Number(f.qty ?? 1)),
        place: actionPlace(s(f.action)),
      });
    case 'item.crafted':
      return t('chronicle.crafted', { item: itemName(s(f.item)) });
    case 'title.unlocked':
      return f.category === 'historical'
        ? t('chronicle.historicalTitle', { title: titleName(s(f.title)) })
        : t('chronicle.titleUnlocked', { title: titleName(s(f.title)), skill: skillName(s(f.skill)), level: s(f.milestone) });
    case 'path.chosen':
    case 'path.changed':
      return t(entry.type === 'path.chosen' ? 'chronicle.pathChosen' : 'chronicle.pathChanged', {
        path: pathName(s(f.primary)),
        secondary: pathName(s(f.secondary)),
      });
    case 'contract.fulfilled':
      return t('chronicle.contract', {
        giver: giverName(s(f.giver)),
        qty: formatNumber(Number(f.qty ?? 0)),
        item: itemName(s(f.item)),
        coins: formatNumber(Number(f.reward_coins ?? 0)),
      });
    default:
      return entry.type;
  }
}

export const chronicleIcon = (entry: ChronicleEntry): string => {
  switch (entry.type) {
    case 'character.arrived':
      return 'flag-variant-outline';
    case 'achievement.unlocked':
      return getAchievement(String(entry.facts.achievement))?.icon ?? 'star-four-points-outline';
    case 'words.earned':
      return 'format-quote-open';
    case 'item.found':
      return 'treasure-chest';
    case 'item.crafted':
      return 'anvil';
    case 'contract.fulfilled':
      return 'script-text-outline';
    case 'path.chosen':
    case 'path.changed':
      return getPath(String(entry.facts.primary))?.icon ?? 'arrow-decision-outline';
    case 'title.unlocked':
      return getTitle(String(entry.facts.title))?.category === 'historical' ? 'crown-outline' : 'medal-outline';
    default:
      return 'circle-small';
  }
};
