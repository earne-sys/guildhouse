import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { SkillState } from '@/api/schemas';
import { getSkill } from '@/content';
import { formatNumber } from '@/lib/format';
import { skillName } from '@/lib/text';
import { space } from '@/theme';

import { SkillIcon } from './icons';
import { ProgressBar } from './ProgressBar';
import { T } from './T';

/** Progress through the current level, 0..1 (1 at the maximum level). */
export function levelProgress(s: SkillState): number {
  if (s.next_level_xp === null) return 1;
  return (s.xp - s.level_xp) / Math.max(1, s.next_level_xp - s.level_xp);
}

export function SkillRow({ skill }: { skill: SkillState }) {
  const { t } = useTranslation();
  const def = getSkill(skill.id);
  const name = skillName(skill.id);
  return (
    <View style={styles.row} accessible accessibilityLabel={`${name}, ${t('common.level', { level: skill.level })}`}>
      <SkillIcon skillId={skill.id} />
      <View style={styles.body}>
        <View style={styles.top}>
          <T v="subheading">{name}</T>
          <T v="subheading">{t('common.levelShort', { level: skill.level })}</T>
        </View>
        <ProgressBar value={levelProgress(skill)} color={def?.color} height={6} />
        <T v="caption">
          {skill.next_level_xp === null
            ? t('character.maxLevel', { xp: formatNumber(skill.xp) })
            : t('character.xpToNext', {
                xp: formatNumber(skill.xp - skill.level_xp),
                need: formatNumber(skill.next_level_xp - skill.level_xp),
                level: skill.level + 1,
              })}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
  body: { flex: 1, gap: space(1) },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
});
