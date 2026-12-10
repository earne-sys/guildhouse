import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { GameState } from '@/api/schemas';
import { ActivityCard } from '@/components/ActivityCard';
import { Button } from '@/components/Button';
import { ErrorScreen } from '@/components/ErrorScreen';
import { Icon, ItemIcon, SkillIcon } from '@/components/icons';
import { LinkRow, Loading } from '@/components/misc';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import {
  type ActionDef,
  actionsForSkill,
  canDoSpecialist,
  CONTENT,
  CONTENT_VERSION,
  estimateGather,
  getContract,
  getItem,
  maxCraftable,
  pathForSkill,
  type SkillId,
} from '@/content';
import { env } from '@/lib/env';
import { formatNumber } from '@/lib/format';
import { actionName, actionPlace, pathName, skillName } from '@/lib/text';
import { useFastForward, useGameState } from '@/state/game';
import { colors, radius, space } from '@/theme';

export default function AdventureScreen() {
  const { t } = useTranslation();
  const { data: state, error, refetch, isFetching } = useGameState();

  if (error) return <ErrorScreen error={error} onRetry={() => void refetch()} />;
  if (!state?.character) return <Loading />;

  const ready = state.contracts.filter((c) => {
    const def = getContract(c.template_id);
    return def && (state.inventory[def.itemId] ?? 0) >= def.qty;
  }).length;

  return (
    <Screen onRefresh={() => void refetch()} refreshing={isFetching}>
      <View>
        <T v="title">{t('adventure.title')}</T>
        <T v="muted">{t('adventure.subtitle', { village: t('regions.greenlands.village'), region: t('regions.greenlands.name') })}</T>
      </View>

      {state.content_version && state.content_version !== CONTENT_VERSION ? (
        <Panel label={t('adventure.versionLabel')}>
          <T v="caption">{t('adventure.versionMismatch', { server: state.content_version, app: CONTENT_VERSION })}</T>
        </Panel>
      ) : null}

      {env.localBackend ? <DevTools hasActivity={!!state.activity} /> : null}

      {state.activity ? (
        <ActivityCard activity={state.activity} />
      ) : (
        <Panel highlight>
          <View style={styles.idle}>
            <Icon name="campfire" size={28} color={colors.ember} />
            <T v="body" style={styles.flex}>
              {t('adventure.idle', { name: state.character.name })}
            </T>
          </View>
        </Panel>
      )}

      <LinkRow
        href="/adventure/contracts"
        icon="script-text-outline"
        title={t('contractsScreen.title')}
        detail={ready ? t('adventure.contractsReady', { count: ready }) : t('adventure.contractsOpen', { count: state.contracts.length })}
      />

      {CONTENT.skills.map((skill) => (
        <SkillSection key={skill.id} skillId={skill.id} state={state} />
      ))}
    </Screen>
  );
}

function SkillSection({ skillId, state }: { skillId: SkillId; state: GameState }) {
  const { t } = useTranslation();
  const skill = state.skills.find((s) => s.id === skillId);
  const level = skill?.level ?? 1;
  return (
    <Panel>
      <View style={styles.sectionHead}>
        <SkillIcon skillId={skillId} />
        <T v="heading" style={styles.flex}>
          {skillName(skillId)}
        </T>
        <T v="subheading">
          {skill && skill.role !== 'unassigned'
            ? t('profession.levelCap', { level, cap: skill.cap })
            : t('common.levelShort', { level })}
        </T>
      </View>
      {actionsForSkill(skillId).map((a) => (
        <ActionRow key={a.id} action={a} level={level} state={state} />
      ))}
    </Panel>
  );
}

function ActionRow({ action, level, state }: { action: ActionDef; level: number; state: GameState }) {
  const { t } = useTranslation();
  const role = state.skills.find((s) => s.id === action.skillId)?.role ?? 'general';
  // Specialist work needs the specialisation, not merely the level (the server checks it too).
  const specialistPath = action.specialist ? pathForSkill(action.skillId) : undefined;
  const notSpecialist = !canDoSpecialist(action, role);
  const tooLow = level < action.levelReq;
  const locked = tooLow || notSpecialist;

  let right: ReactNode;
  if (locked) {
    right = (
      <View style={styles.lock}>
        <Icon name="lock-outline" size={16} color={colors.locked} />
        {tooLow ? <T v="caption">{t('common.levelShort', { level: action.levelReq })}</T> : null}
      </View>
    );
  } else if (action.kind === 'gather') {
    const toolId = action.toolSlot ? state.tools.find((x) => x.id === state.equipment[action.toolSlot!])?.item_id : undefined;
    const factor = toolId ? (getItem(toolId)?.tool?.timeFactor ?? 1) : 1;
    const e = estimateGather(action, level, factor);
    const main = Object.entries(e.itemsPerHour).sort((a, b) => b[1] - a[1])[0];
    right = (
      <View style={styles.rate}>
        {main ? <ItemIcon itemId={main[0]} size={28} /> : null}
        <T v="caption">{t('adventure.perHour', { qty: formatNumber(main?.[1] ?? 0) })}</T>
      </View>
    );
  } else {
    const max = maxCraftable(action, state.inventory);
    right = (
      <View style={styles.rate}>
        {action.outputs[0] ? <ItemIcon itemId={action.outputs[0].itemId} size={28} /> : null}
        <T v="caption" style={{ color: max > 0 ? colors.success : colors.textMuted }}>
          {max > 0 ? t('adventure.canMake', { count: max }) : t('adventure.needMaterials')}
        </T>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={
        notSpecialist && specialistPath
          ? t(action.specialist === 'primary' ? 'profession.specialistPrimary' : 'profession.specialistAny', {
              path: pathName(specialistPath.id),
            })
          : tooLow
            ? t('common.requires', { skill: skillName(action.skillId), level: action.levelReq })
            : undefined
      }
      onPress={() => router.push(`/adventure/${action.id}`)}
      style={({ pressed }) => [styles.action, locked && styles.locked, pressed && styles.pressed]}
    >
      <View style={styles.flex}>
        <T v="subheading" style={locked ? { color: colors.textMuted } : undefined}>
          {actionName(action.id)}
        </T>
        <T v="caption" numberOfLines={1}>
          {actionPlace(action.id)}
        </T>
        {specialistPath ? (
          <T v="caption" style={{ color: notSpecialist ? colors.textMuted : colors.gold }}>
            ✦ {t('profession.specialistShort', { path: pathName(specialistPath.id) })}
          </T>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

/** Only with the local backend (npm run local): skip time to test timers. */
function DevTools({ hasActivity }: { hasActivity: boolean }) {
  const { t } = useTranslation();
  const ff = useFastForward();
  return (
    <Panel label={t('dev.label')}>
      <T v="caption">{t('dev.body')}</T>
      <View style={styles.devRow}>
        {[900, 3600, 28800].map((s) => (
          <Button
            key={s}
            small
            variant="secondary"
            title={t('dev.skip', { minutes: s / 60 })}
            disabled={!hasActivity}
            loading={ff.isPending && ff.variables === s}
            onPress={() => ff.mutate(s)}
          />
        ))}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  idle: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(2),
    paddingHorizontal: space(3),
    borderRadius: radius.sm,
    backgroundColor: colors.backgroundDeep,
    minHeight: 56,
  },
  locked: { opacity: 0.6 },
  pressed: { opacity: 0.75 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  rate: { alignItems: 'flex-end', gap: 2 },
  devRow: { flexDirection: 'row', gap: space(2), flexWrap: 'wrap' },
});
