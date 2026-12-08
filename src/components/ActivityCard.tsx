import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { GameState } from '@/api/schemas';
import { getAction, getSkill } from '@/content';
import { formatCountdown, formatNumber } from '@/lib/format';
import { actionName, actionPlace, itemName } from '@/lib/text';
import { useServerNow } from '@/state/clock';
import { useClaimActivity } from '@/state/game';
import { colors, space } from '@/theme';

import { Button } from './Button';
import { SkillIcon } from './icons';
import { ErrorText } from './misc';
import { Panel } from './Panel';
import { ProgressBar } from './ProgressBar';
import { T } from './T';

type Activity = NonNullable<GameState['activity']>;

/**
 * What the character is doing right now. The countdown runs on server time;
 * the "so far" figure is only an estimate: the server decides the real
 * result when the activity is collected.
 */
export function ActivityCard({ activity }: { activity: Activity }) {
  const { t } = useTranslation();
  const now = useServerNow(1000);
  const claim = useClaimActivity();
  const [confirmStop, setConfirmStop] = useState(false);

  const action = getAction(activity.action_id);
  const start = Date.parse(activity.started_at);
  const end = Date.parse(activity.ends_at);
  const done = now >= end;
  const elapsed = (Math.min(now, end) - start) / 1000;
  const snap = activity.snapshot;

  let soFar = '';
  if (snap.kind === 'gather' && action?.kind === 'gather' && snap.attempt_seconds && snap.success !== undefined) {
    const attempts = Math.floor(elapsed / snap.attempt_seconds);
    const mains = action.drops.filter((d) => d.mode === 'main');
    const top = [...mains].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))[0];
    const total = mains.reduce((s, d) => s + (d.weight ?? 0), 0) || 1;
    if (top) {
      const avg = ((top.qtyMin ?? 1) + (top.qtyMax ?? top.qtyMin ?? 1)) / 2;
      const n = (attempts * snap.success * (top.weight ?? 0) * avg) / total;
      soFar = t('adventure.soFarGather', { count: Math.round(n), qty: formatNumber(n), item: itemName(top.itemId) });
    }
  } else if (snap.kind === 'craft' && action?.kind === 'craft' && snap.seconds_per_craft) {
    const crafts = Math.min(activity.planned_count ?? 0, Math.floor(elapsed / snap.seconds_per_craft));
    const out = action.outputs[0];
    soFar = t('adventure.soFarCraft', {
      done: formatNumber(crafts),
      planned: formatNumber(activity.planned_count ?? 0),
      item: out ? itemName(out.itemId) : '',
    });
  }

  const collect = () =>
    claim.mutate(activity.id, {
      onSuccess: () => {
        setConfirmStop(false);
        router.push('/result');
      },
    });

  return (
    <Panel highlight label={done ? t('adventure.finished') : t('adventure.inProgress')}>
      <View style={styles.head}>
        <SkillIcon skillId={action?.skillId ?? ''} size={44} />
        <View style={styles.flex}>
          <T v="heading">{actionName(activity.action_id)}</T>
          <T v="caption">{actionPlace(activity.action_id)}</T>
        </View>
      </View>
      <ProgressBar
        value={(now - start) / (end - start)}
        color={getSkill(action?.skillId ?? '')?.color}
        accessibilityLabel={t('adventure.progress')}
      />
      <View style={styles.between}>
        <T v="subheading" accessibilityLiveRegion="polite">
          {done ? t('adventure.readyToCollect') : t('adventure.timeLeft', { time: formatCountdown(end - now) })}
        </T>
        {soFar ? (
          <T v="caption">
            {soFar} ({t('common.estimate')})
          </T>
        ) : null}
      </View>
      <T v="caption">{t('adventure.keepsRunning')}</T>

      <ErrorText error={claim.error} />
      {done ? (
        <Button title={t('adventure.collect')} icon="treasure-chest" onPress={collect} loading={claim.isPending} />
      ) : confirmStop ? (
        <View style={styles.confirm}>
          <T v="body">{t('adventure.stopConfirm')}</T>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title={t('common.cancel')} variant="secondary" onPress={() => setConfirmStop(false)} />
            </View>
            <View style={styles.flex}>
              <Button title={t('adventure.stopNow')} variant="danger" onPress={collect} loading={claim.isPending} />
            </View>
          </View>
        </View>
      ) : (
        <Button title={t('adventure.stopAndCollect')} variant="secondary" icon="stop-circle-outline" onPress={() => setConfirmStop(true)} />
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: space(3), alignItems: 'center' },
  flex: { flex: 1 },
  between: { gap: 2 },
  confirm: { gap: space(2), padding: space(3), borderRadius: 8, backgroundColor: colors.backgroundDeep },
  buttons: { flexDirection: 'row', gap: space(2) },
});
