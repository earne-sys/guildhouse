import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { capFor, CONFIG, CONTENT, type PathDef, type PathId, pathForSkill, playablePaths, roleFor, topTitleFor } from '@/content';
import { pathFocus, pathName, pathPerk, pathPitch, pathTitle, skillName, titleName } from '@/lib/text';
import { colors, radius, space } from '@/theme';

import { Icon, SkillIcon } from './icons';
import { Panel } from './Panel';
import { T } from './T';

export interface PathChoice {
  primary: PathId | null;
  secondary: PathId | null;
}

/** Whether a path's specialist work is open to it as a secondary specialisation too. */
const opensAsSecondary = (p: PathDef) => CONTENT.actions.some((a) => a.skillId === p.skillId && a.specialist === 'any');

/**
 * "Choose Your Path": a primary profession, a secondary specialisation, and what that means for
 * every skill. Used when creating a character and when choosing or changing a path later. The
 * server checks the same rules (game_private.check_paths).
 */
export function PathPicker({ value, onChange }: { value: PathChoice; onChange: (v: PathChoice) => void }) {
  const { t } = useTranslation();
  const { primary: primaryCap, secondary: secondaryCap, general: generalCap } = CONFIG.mastery;
  const primary = CONTENT.paths.find((p) => p.id === value.primary) ?? null;
  const secondary = CONTENT.paths.find((p) => p.id === value.secondary) ?? null;

  const pickPrimary = (p: PathDef) => {
    // Keep the specialisation unless it is now the profession; otherwise suggest a partner.
    const keep = value.secondary && value.secondary !== p.id ? value.secondary : null;
    onChange({ primary: p.id, secondary: keep ?? p.partner });
  };

  return (
    <>
      <Panel label={t('pathScreen.primary')}>
        <T v="caption">{t('pathScreen.primaryHint', { level: primaryCap })}</T>
        <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t('pathScreen.primary')}>
          {CONTENT.paths.map((p) => (
            <PathCard key={p.id} path={p} selected={p.id === value.primary} onPress={() => pickPrimary(p)} />
          ))}
        </View>
      </Panel>

      {primary?.skillId ? (
        <Panel highlight>
          <View style={styles.detailHead}>
            <SkillIcon skillId={primary.skillId} size={44} />
            <T v="heading" style={styles.flex}>
              {pathTitle(primary.id)}
            </T>
          </View>
          <T v="body">{pathPitch(primary.id)}</T>
          <T v="caption">{t('pathScreen.maxLevel', { skill: skillName(primary.skillId), level: primaryCap })}</T>
          <T v="caption" style={styles.perk}>
            ✦ {pathPerk(primary.id)}
          </T>
        </Panel>
      ) : null}

      <Panel label={t('pathScreen.secondary')}>
        <T v="caption">{t('pathScreen.secondaryHint', { level: secondaryCap, general: generalCap })}</T>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('pathScreen.secondary')}>
          {playablePaths()
            .filter((p) => p.id !== value.primary)
            .map((p) => {
              const selected = p.id === value.secondary;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  aria-checked={selected}
                  accessibilityLabel={pathName(p.id)}
                  onPress={() => onChange({ primary: value.primary, secondary: p.id })}
                  style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
                >
                  <Icon name={p.icon} size={16} color={selected ? colors.onGold : colors.gold} />
                  <T v="caption" style={{ color: selected ? colors.onGold : colors.text }}>
                    {pathName(p.id)}
                  </T>
                </Pressable>
              );
            })}
        </View>
        {secondary?.skillId ? (
          <View style={styles.secondaryNote}>
            <T v="caption">{t('pathScreen.maxLevel', { skill: skillName(secondary.skillId), level: secondaryCap })}</T>
            {opensAsSecondary(secondary) ? (
              <T v="caption" style={styles.perk}>
                ✦ {pathPerk(secondary.id)}
              </T>
            ) : null}
          </View>
        ) : null}
      </Panel>

      <Panel label={t('pathScreen.potential')}>
        {CONTENT.skills.map((s) => {
          const role = value.primary ? roleFor(s.id, value.primary, value.secondary) : 'general';
          const cap = capFor(role, s.id);
          const roleText = role === 'primary' || role === 'secondary' ? t(`profession.roles.${role}`) : null;
          const skillPath = pathForSkill(s.id);
          const top = skillPath ? topTitleFor(skillPath.id, s.id, role) : undefined;
          return (
            <View key={s.id} style={styles.potentialRow} accessible accessibilityLabel={`${skillName(s.id)}: ${t('pathScreen.max', { level: cap })}`}>
              <SkillIcon skillId={s.id} size={28} />
              <View style={styles.flex}>
                <T v="body">{skillName(s.id)}</T>
                <T v="caption">
                  {roleText ? <T v="caption" style={{ color: colors.gold }}>{roleText} · </T> : null}
                  {top ? t('pathScreen.upTo', { title: titleName(top.id) }) : null}
                </T>
              </View>
              <T v="subheading" style={{ color: cap === primaryCap ? colors.goldBright : cap === secondaryCap ? colors.text : colors.textMuted }}>
                {t('pathScreen.max', { level: cap })}
              </T>
            </View>
          );
        })}
        <T v="caption">{t('pathScreen.openToAll')}</T>
      </Panel>
    </>
  );
}

function PathCard({ path, selected, onPress }: { path: PathDef; selected: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const playable = path.skillId !== null;
  const name = pathName(path.id);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: !playable }}
      aria-checked={selected}
      accessibilityLabel={`${name}. ${playable ? pathFocus(path.id) : t('pathScreen.opensIn', { version: path.opensIn })}`}
      disabled={!playable}
      onPress={onPress}
      style={({ pressed }) => [styles.card, selected && styles.cardSelected, !playable && styles.cardLocked, pressed && styles.pressed]}
    >
      <View style={styles.cardHead}>
        {/* The chosen card shows a tick instead of its icon, so the choice doesn't rest on colour alone. */}
        <Icon
          name={selected ? 'check-circle' : path.icon}
          size={20}
          color={selected ? colors.goldBright : playable ? colors.gold : colors.locked}
        />
        <T v="subheading" style={[styles.flex, !playable && { color: colors.textMuted }]}>
          {name}
        </T>
        {!playable ? <Icon name="lock-outline" size={16} color={colors.locked} /> : null}
      </View>
      <T v="caption">{playable ? pathFocus(path.id) : t('pathScreen.opensIn', { version: path.opensIn })}</T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    gap: space(1),
    padding: space(3),
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundDeep,
    minHeight: 88,
  },
  cardSelected: { borderColor: colors.goldBright, backgroundColor: colors.surfaceRaised },
  cardLocked: { opacity: 0.6 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  pressed: { opacity: 0.75 },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  perk: { color: colors.gold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    minHeight: 36,
    paddingHorizontal: space(3),
    borderRadius: radius.round,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: { backgroundColor: colors.gold, borderColor: colors.goldBright },
  secondaryNote: { gap: space(1) },
  potentialRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
});
