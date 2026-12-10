import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { GameState } from '@/api/schemas';
import { Button } from '@/components/Button';
import { ItemIcon, SkillIcon } from '@/components/icons';
import { ErrorText, ItemLine, Loading } from '@/components/misc';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import {
  attemptSeconds,
  canDoSpecialist,
  CONFIG,
  type CraftActionDef,
  estimateGather,
  type GatherActionDef,
  getAction,
  getItem,
  getSkill,
  maxCraftable,
  pathForSkill,
  successChance,
} from '@/content';
import { formatDuration, formatNumber, formatPercent } from '@/lib/format';
import { actionName, actionPlace, itemName, pathName, skillName } from '@/lib/text';
import { useGameState, useStartActivity } from '@/state/game';
import { colors, radius, space } from '@/theme';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/adventure');
}

export default function ActionScreen() {
  const { t } = useTranslation();
  const { actionId } = useLocalSearchParams<{ actionId: string }>();
  const action = getAction(actionId ?? '');
  const { data: state } = useGameState();

  if (!action) {
    return (
      <Screen edges={[]}>
        <T v="body">{t('action.unknown')}</T>
      </Screen>
    );
  }
  if (!state?.character) return <Loading />;

  const skill = state.skills.find((s) => s.id === action.skillId);
  const level = skill?.level ?? 1;
  // Specialist work needs the specialisation, not merely the level (the server checks it too).
  const specialistPath = action.specialist ? pathForSkill(action.skillId) : undefined;
  const notSpecialist = !canDoSpecialist(action, skill?.role ?? 'general');
  const tooLow = level < action.levelReq;
  const locked = tooLow || notSpecialist;
  // At a limit below the skill's maximum: finds still come, experience doesn't.
  const atLimit = !!skill && skill.next_level_xp === null && skill.cap < (getSkill(action.skillId)?.maxLevel ?? 99);

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: skillName(action.skillId) }} />
      <View style={styles.head}>
        <SkillIcon skillId={action.skillId} size={52} />
        <View style={styles.flex}>
          <T v="title">{actionName(action.id)}</T>
          <T v="muted">{actionPlace(action.id)}</T>
          {specialistPath ? (
            <T v="caption" style={{ color: colors.gold }}>
              ✦ {t('profession.specialistShort', { path: pathName(specialistPath.id) })}
            </T>
          ) : null}
        </View>
      </View>

      {notSpecialist && specialistPath ? (
        <Panel>
          <T v="body">
            {t(action.specialist === 'primary' ? 'profession.specialistPrimary' : 'profession.specialistAny', {
              path: pathName(specialistPath.id),
            })}
          </T>
        </Panel>
      ) : tooLow ? (
        <Panel>
          <T v="body">{t('common.requires', { skill: skillName(action.skillId), level: action.levelReq })}</T>
          <T v="caption">{t('action.currentLevel', { level })}</T>
        </Panel>
      ) : null}

      {atLimit && !locked && skill ? (
        <Panel>
          <T v="caption">{t('profession.atLimitNote', { skill: skillName(action.skillId), cap: skill.cap })}</T>
        </Panel>
      ) : null}

      {action.kind === 'gather' ? (
        <GatherPanel action={action} level={level} state={state} locked={locked} />
      ) : (
        <CraftPanel action={action} state={state} locked={locked} />
      )}
    </Screen>
  );
}

function rarityHint(share: number): string {
  if (share >= 0.5) return 'action.mostly';
  if (share >= 0.1) return 'action.sometimes';
  return 'action.rarely';
}

function GatherPanel({ action, level, state, locked }: { action: GatherActionDef; level: number; state: GameState; locked: boolean }) {
  const { t } = useTranslation();
  const start = useStartActivity();
  const [duration, setDuration] = useState(3600);

  const toolInstance = action.toolSlot ? state.equipment[action.toolSlot] : undefined;
  const toolItem = state.tools.find((x) => x.id === toolInstance)?.item_id;
  const factor = toolItem ? (getItem(toolItem)?.tool?.timeFactor ?? 1) : 1;
  const chance = successChance(action, level);
  const est = estimateGather(action, level, factor);
  const hours = duration / 3600;
  const mains = action.drops.filter((d) => d.mode === 'main');
  const bonuses = action.drops.filter((d) => d.mode === 'bonus');
  const totalWeight = mains.reduce((s, d) => s + (d.weight ?? 0), 0) || 1;
  const busy = !!state.activity;

  return (
    <>
      <Panel label={t('action.whatYouFind')}>
        {mains.map((d) => (
          <View key={d.itemId} style={styles.drop}>
            <ItemIcon itemId={d.itemId} size={36} />
            <View style={styles.flex}>
              <T v="body">{itemName(d.itemId)}</T>
              <T v="caption">{t(rarityHint((d.weight ?? 0) / totalWeight))}</T>
            </View>
          </View>
        ))}
        {bonuses.map((d) => (
          <View key={d.itemId} style={styles.drop}>
            <ItemIcon itemId={d.itemId} size={36} />
            <View style={styles.flex}>
              <T v="body">{itemName(d.itemId)}</T>
              <T v="caption">{t('action.veryRarely')}</T>
            </View>
          </View>
        ))}
      </Panel>

      <Panel label={t('action.howItGoes')}>
        <T v="body">
          {t('action.attempt', { time: formatDuration(attemptSeconds(action, factor)), chance: formatPercent(chance) })}
        </T>
        {action.toolSlot ? (
          <T v="caption">
            {!toolItem
              ? t('action.noTool', { slot: t(`toolSlots.${action.toolSlot}`) })
              : factor < 1
                ? t('action.withTool', { tool: itemName(toolItem), speed: formatPercent(1 - factor) })
                : t('action.withWornTool', { tool: itemName(toolItem) })}
          </T>
        ) : null}
        <T v="caption">{t('action.xpEach', { xp: action.xp, skill: skillName(action.skillId) })}</T>
      </Panel>

      <Panel label={t('action.howLong')}>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {CONFIG.activityDurations.map((d) => (
            <Pressable
              key={d}
              accessibilityRole="radio"
              accessibilityState={{ checked: d === duration }}
              onPress={() => setDuration(d)}
              style={[styles.chip, d === duration && styles.chipOn]}
            >
              <T v="subheading" style={{ color: d === duration ? colors.onGold : colors.text }}>
                {formatDuration(d)}
              </T>
            </Pressable>
          ))}
        </View>
        <T v="body">
          {Object.entries(est.itemsPerHour)
            .filter(([, n]) => n * hours >= 0.5)
            .map(([id, n]) => t('action.aboutItems', { qty: formatNumber(n * hours), item: itemName(id) }))
            .join(' · ')}
          {' · '}
          {t('action.aboutXp', { xp: formatNumber(est.xpPerHour * hours) })}
        </T>
        <T v="caption">{t('action.estimateNote')}</T>
      </Panel>

      <ErrorText error={start.error} />
      {busy ? <T v="caption">{t('action.busy')}</T> : null}
      <Button
        title={t('action.begin', { duration: formatDuration(duration) })}
        icon="play"
        disabled={locked || busy || (!!action.toolSlot && !toolItem)}
        loading={start.isPending}
        onPress={() => start.mutate({ actionId: action.id, durationSeconds: duration }, { onSuccess: goBack })}
      />
    </>
  );
}

function CraftPanel({ action, state, locked }: { action: CraftActionDef; state: GameState; locked: boolean }) {
  const { t } = useTranslation();
  const start = useStartActivity();
  const max = maxCraftable(action, state.inventory);
  const [qty, setQty] = useState(Math.min(1, max) || 1);
  const busy = !!state.activity;
  const q = Math.max(1, Math.min(qty, Math.max(1, max)));
  const out = action.outputs[0];

  return (
    <>
      <Panel label={t('action.makes')}>
        {out ? (
          <View style={styles.drop}>
            <ItemIcon itemId={out.itemId} size={44} />
            <View style={styles.flex}>
              <T v="subheading">{itemName(out.itemId)}</T>
              <T v="caption">
                {getItem(out.itemId)?.tool
                  ? t('action.toolNote', {
                      speed: formatPercent(1 - (getItem(out.itemId)?.tool?.timeFactor ?? 1)),
                      skill: skillName(getItem(out.itemId)!.tool!.useSkill),
                      level: getItem(out.itemId)!.tool!.useLevel,
                    })
                  : t('action.perCraft', { time: formatDuration(action.seconds), xp: action.xp })}
              </T>
            </View>
          </View>
        ) : null}
      </Panel>

      <Panel label={t('action.materials')}>
        {action.inputs.map((i) => {
          const have = state.inventory[i.itemId] ?? 0;
          const need = i.qty * q;
          return (
            <ItemLine
              key={i.itemId}
              itemId={i.itemId}
              qty={need}
              note={t('action.needEach', { qty: i.qty })}
              right={
                <T v="subheading" style={{ color: have >= need ? colors.success : colors.danger }}>
                  {t('action.haveNeed', { have: formatNumber(have), need: formatNumber(need) })}
                </T>
              }
            />
          );
        })}
        {max === 0 ? <T v="caption" style={{ color: colors.danger }}>{t('action.notEnough')}</T> : null}
      </Panel>

      <Panel label={t('action.howMany')}>
        <View style={styles.stepper}>
          <Button small variant="secondary" title="−" onPress={() => setQty(Math.max(1, q - 1))} disabled={q <= 1} />
          <T v="number" style={styles.qty}>
            {q}
          </T>
          <Button small variant="secondary" title="+" onPress={() => setQty(Math.min(Math.max(1, max), q + 1))} disabled={q >= max} />
          <Button small variant="ghost" title={t('action.max', { count: max })} onPress={() => setQty(Math.max(1, max))} disabled={max <= 1} />
        </View>
        <T v="body">
          {t('action.craftTotal', { time: formatDuration(q * action.seconds), xp: formatNumber(q * action.xp) })}
        </T>
        <T v="caption">{t('action.reserveNote')}</T>
      </Panel>

      <ErrorText error={start.error} />
      {busy ? <T v="caption">{t('action.busy')}</T> : null}
      <Button
        title={t('action.beginCraft', { count: q })}
        icon="anvil"
        disabled={locked || busy || max === 0}
        loading={start.isPending}
        onPress={() => start.mutate({ actionId: action.id, quantity: q }, { onSuccess: goBack })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
  flex: { flex: 1, gap: 2 },
  drop: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: {
    minHeight: 40,
    minWidth: 64,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space(3),
    borderRadius: radius.round,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.gold, borderColor: colors.goldBright },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  qty: { minWidth: 44, textAlign: 'center' },
});
