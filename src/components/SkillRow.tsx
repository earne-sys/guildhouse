import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { SkillState } from '@/api/schemas';
import { getSkill, getTitle, nextTitleFor, pathForSkill, roleCanReachTitle, roleNeededForTitle } from '@/content';
import { formatNumber } from '@/lib/format';
import { skillName, titleName, titleRarityName } from '@/lib/text';
import { colors, space, titleRarityColors } from '@/theme';

import { Icon, SkillIcon } from './icons';
import { Pill } from './misc';
import { ProgressBar } from './ProgressBar';
import { T } from './T';

/** Progress through the current level, 0..1 (1 at the character's limit for the skill). */
export function levelProgress(s: SkillState): number {
  if (s.next_level_xp === null) return 1;
  return (s.xp - s.level_xp) / Math.max(1, s.next_level_xp - s.level_xp);
}

/** "Next: Forester at level 20 · 8 to go", or what the next title needs. */
export function useNextTitleText(skill: SkillState): string {
  const { t } = useTranslation();
  const path = pathForSkill(skill.id);
  const next = path ? nextTitleFor(path.id, skill.level) : undefined;
  if (!next) return t('titlesScreen.allReached');
  if (roleCanReachTitle(skill.role, skill.id, next.minLevel!)) {
    return t('titlesScreen.next', { title: titleName(next.id), level: next.minLevel, count: next.minLevel! - skill.level });
  }
  const need = roleNeededForTitle(skill.id, next.minLevel!) === 'primary' ? 'titlesScreen.needsPrimary' : 'titlesScreen.needsSecondary';
  return t('titlesScreen.nextRestricted', { title: titleName(next.id), level: next.minLevel, need: t(need, { skill: skillName(skill.id) }) });
}

/** A title in its rarity colour, with the rarity's name (colour never says it alone). */
export function TitleLine({ titleId, size = 'body' }: { titleId: string | null; size?: 'body' | 'subheading' }) {
  const { t } = useTranslation();
  const title = titleId ? getTitle(titleId) : undefined;
  if (!titleId || !title) return <T v="caption">{t('titlesScreen.never')}</T>;
  const color = titleRarityColors[title.rarity];
  return (
    <View style={styles.titleLine}>
      <Icon name={title.category === 'historical' ? 'crown-outline' : 'medal-outline'} size={size === 'body' ? 15 : 18} color={color} />
      <T v={size} style={{ color }}>
        {titleName(titleId)}
      </T>
      <T v="caption">{titleRarityName(title.rarity)}</T>
    </View>
  );
}

/**
 * One skill: its current title, level and limit for this character, what it is to them
 * (profession, specialisation or general), progress, and the next title. Opens the skill's titles.
 */
export function SkillRow({ skill }: { skill: SkillState }) {
  const { t } = useTranslation();
  const def = getSkill(skill.id);
  const name = skillName(skill.id);
  const role = skill.role === 'primary' || skill.role === 'secondary' ? t(`profession.roles.${skill.role}`) : null;
  const level =
    skill.role === 'unassigned'
      ? t('common.levelShort', { level: skill.level })
      : t('profession.levelCap', { level: skill.level, cap: skill.cap });
  const atTop = skill.cap >= (def?.maxLevel ?? 99);
  const next = useNextTitleText(skill);
  const title = skill.title ? titleName(skill.title) : t('titlesScreen.never');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, role, level, title, next].filter(Boolean).join(', ')}
      onPress={() => router.push({ pathname: '/character/titles', params: { skill: skill.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <SkillIcon skillId={skill.id} />
      <View style={styles.body}>
        <View style={styles.top}>
          <View style={styles.name}>
            <T v="subheading">{name}</T>
            {role ? <Pill text={role} /> : null}
          </View>
          <T v="subheading">{level}</T>
        </View>
        <TitleLine titleId={skill.title} />
        <ProgressBar value={levelProgress(skill)} color={def?.color} height={6} />
        <T v="caption">
          {skill.next_level_xp === null
            ? atTop
              ? t('character.maxLevel', { xp: formatNumber(skill.xp) })
              : t('profession.atLimit', { xp: formatNumber(skill.xp) })
            : t('character.xpToNext', {
                xp: formatNumber(skill.xp - skill.level_xp),
                need: formatNumber(skill.next_level_xp - skill.level_xp),
                level: skill.level + 1,
              })}
        </T>
        <T v="caption">{next}</T>
        {skill.archived_xp > 0 ? <T v="caption">{t('profession.archived', { xp: formatNumber(skill.archived_xp) })}</T> : null}
      </View>
      <Icon name="chevron-right" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
  pressed: { opacity: 0.75 },
  body: { flex: 1, gap: space(1) },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(2) },
  name: { flexDirection: 'row', alignItems: 'center', gap: space(2), flexShrink: 1, flexWrap: 'wrap' },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: space(1), flexWrap: 'wrap' },
});
