import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { SkillState } from '@/api/schemas';
import { getSkill } from '@/content';
import { formatNumber } from '@/lib/format';
import { skillName } from '@/lib/text';
import { space } from '@/theme';

import { SkillIcon } from './icons';
import { Pill } from './misc';
import { ProgressBar } from './ProgressBar';
import { T } from './T';

/** Progress through the current level, 0..1 (1 at the character's limit for the skill). */
export function levelProgress(s: SkillState): number {
  if (s.next_level_xp === null) return 1;
  return (s.xp - s.level_xp) / Math.max(1, s.next_level_xp - s.level_xp);
}

/**
 * One skill with its level, its limit for this character and what it is to them: their
 * profession, their specialisation or a general skill.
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
  return (
    <View style={styles.row} accessible accessibilityLabel={[name, role, level].filter(Boolean).join(', ')}>
      <SkillIcon skillId={skill.id} />
      <View style={styles.body}>
        <View style={styles.top}>
          <View style={styles.name}>
            <T v="subheading">{name}</T>
            {role ? <Pill text={role} /> : null}
          </View>
          <T v="subheading">{level}</T>
        </View>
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
        {skill.archived_xp > 0 ? <T v="caption">{t('profession.archived', { xp: formatNumber(skill.archived_xp) })}</T> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
  body: { flex: 1, gap: space(1) },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(2) },
  name: { flexDirection: 'row', alignItems: 'center', gap: space(2), flexShrink: 1, flexWrap: 'wrap' },
});
