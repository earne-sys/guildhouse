import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { GameState, SkillState } from '@/api/schemas';
import { ErrorScreen } from '@/components/ErrorScreen';
import { Icon, SkillIcon } from '@/components/icons';
import { ErrorText, Loading, Pill } from '@/components/misc';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { TitleLine } from '@/components/SkillRow';
import { T } from '@/components/T';
import { Toggle } from '@/components/Toggle';
import { CONTENT, getTitle, pathForSkill, roleCanReachTitle, roleNeededForTitle, type TitleDef, titlesForPath } from '@/content';
import { formatDate } from '@/lib/format';
import { skillName, titleName, titleRarityName } from '@/lib/text';
import { useGameState, useSetTitlesHidden } from '@/state/game';
import { colors, radius, space, titleRarityColors } from '@/theme';

/**
 * Titles: a profession's 15 titles (achieved, current, upcoming, and those its role can't reach),
 * the character's historical titles, and whether other players may see them. The server decides
 * every title; this screen only shows them.
 */
export default function TitlesScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ skill?: string }>();
  const { data: state, error, refetch, isFetching } = useGameState();
  const hide = useSetTitlesHidden();
  const [picked, setPicked] = useState<string | null>(null);

  if (error) return <ErrorScreen error={error} onRetry={() => void refetch()} />;
  if (!state?.character) return <Loading />;

  const c = state.character;
  const primary = state.skills.find((s) => s.role === 'primary')?.id;
  const skillId = picked ?? params.skill ?? primary ?? CONTENT.skills[0]!.id;
  const skill = state.skills.find((s) => s.id === skillId);
  const historical = state.titles.filter((x) => getTitle(x.id)?.category === 'historical');

  return (
    <Screen edges={[]} onRefresh={() => void refetch()} refreshing={isFetching}>
      <T v="muted">{t('titlesScreen.intro')}</T>

      <Panel>
        <View style={styles.switchRow}>
          <T v="body" style={styles.flex}>
            {t('titlesScreen.show')}
          </T>
          <Toggle
            label={t('titlesScreen.show')}
            value={!c.titles_hidden}
            disabled={hide.isPending}
            onChange={(show) => hide.mutate(!show)}
          />
        </View>
        <T v="caption">{t('titlesScreen.showHint')}</T>
        <ErrorText error={hide.error} />
      </Panel>

      <Panel label={t('titlesScreen.profession')}>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('titlesScreen.profession')}>
          {CONTENT.skills.map((s) => {
            const selected = s.id === skillId;
            return (
              <Pressable
                key={s.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                aria-checked={selected}
                accessibilityLabel={skillName(s.id)}
                onPress={() => setPicked(s.id)}
                style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
              >
                <T v="caption" style={{ color: selected ? colors.onGold : colors.text }}>
                  {skillName(s.id)}
                </T>
              </Pressable>
            );
          })}
        </View>
        {skill ? <Ladder skill={skill} state={state} /> : null}
      </Panel>

      <Panel label={t('titlesScreen.historical')}>
        {historical.length === 0 ? (
          <T v="caption">{t('titlesScreen.noHistorical')}</T>
        ) : (
          historical.map((h) => (
            <View key={h.id} style={styles.historical}>
              <TitleLine titleId={h.id} size="subheading" />
              <T v="caption">
                {[getTitle(h.id)?.worldFirst ? t('titlesScreen.worldFirst') : null, t('titlesScreen.earned', { date: formatDate(h.unlocked_at) })]
                  .filter(Boolean)
                  .join(' · ')}
              </T>
            </View>
          ))
        )}
      </Panel>
    </Screen>
  );
}

type Status = 'current' | 'earned' | 'earnedInactive' | 'upcoming' | 'restricted';

function Ladder({ skill, state }: { skill: SkillState; state: GameState }) {
  const { t } = useTranslation();
  const path = pathForSkill(skill.id);
  if (!path) return null;
  const earned = new Map(state.titles.map((x) => [x.id, x]));
  const role = skill.role === 'primary' || skill.role === 'secondary' ? t(`profession.roles.${skill.role}`) : null;

  const statusOf = (title: TitleDef): Status => {
    if (title.id === skill.title) return 'current';
    if (earned.has(title.id)) return title.minLevel! > skill.level ? 'earnedInactive' : 'earned';
    return roleCanReachTitle(skill.role, skill.id, title.minLevel!) ? 'upcoming' : 'restricted';
  };

  return (
    <View style={styles.ladder}>
      <View style={styles.ladderHead}>
        <SkillIcon skillId={skill.id} size={44} />
        <View style={styles.flex}>
          <TitleLine titleId={skill.title} size="subheading" />
          <T v="caption">
            {[skillName(skill.id), t('profession.levelCap', { level: skill.level, cap: skill.cap }), role].filter(Boolean).join(' · ')}
          </T>
        </View>
      </View>

      {titlesForPath(path.id).map((title) => {
        const status = statusOf(title);
        const record = earned.get(title.id);
        const reached = status === 'current' || status === 'earned' || status === 'earnedInactive';
        const color = reached ? titleRarityColors[title.rarity] : colors.textMuted;
        let note: string;
        if (status === 'current') note = t('titlesScreen.current');
        else if (status === 'earned') note = t('titlesScreen.earned', { date: formatDate(record!.unlocked_at) });
        else if (status === 'earnedInactive') note = t('titlesScreen.earnedInactive', { date: formatDate(record!.unlocked_at) });
        else if (status === 'upcoming') note = t('titlesScreen.upcoming', { count: title.minLevel! - skill.level });
        else
          note = t(roleNeededForTitle(skill.id, title.minLevel!) === 'primary' ? 'titlesScreen.needsPrimary' : 'titlesScreen.needsSecondary', {
            skill: skillName(skill.id),
          });
        return (
          <View
            key={title.id}
            style={[styles.rung, status === 'current' && styles.rungCurrent]}
            accessible
            accessibilityLabel={`${titleName(title.id)}, ${t('titlesScreen.level', { level: title.minLevel })}, ${titleRarityName(title.rarity)}. ${note}`}
          >
            <Icon
              name={reached ? 'medal-outline' : status === 'restricted' ? 'lock-outline' : 'circle-outline'}
              size={18}
              color={status === 'restricted' ? colors.locked : color}
            />
            <View style={styles.flex}>
              <T v="body" style={{ color: reached ? color : colors.textMuted }}>
                {titleName(title.id)}
              </T>
              <T v="caption">
                {t('titlesScreen.level', { level: title.minLevel })} · {titleRarityName(title.rarity)}
              </T>
            </View>
            {status === 'current' ? <Pill text={note} /> : <T v="caption" style={styles.note}>{note}</T>}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: space(3),
    borderRadius: radius.round,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: { backgroundColor: colors.gold, borderColor: colors.goldBright },
  ladder: { gap: space(2) },
  ladderHead: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingBottom: space(2) },
  rung: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(2),
    paddingHorizontal: space(3),
    borderRadius: radius.sm,
    backgroundColor: colors.backgroundDeep,
  },
  rungCurrent: { borderWidth: 1, borderColor: colors.gold, backgroundColor: colors.surfaceRaised },
  note: { maxWidth: '42%', textAlign: 'right' },
  historical: { gap: space(1) },
});
