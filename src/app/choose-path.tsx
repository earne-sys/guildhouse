import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { GameState } from '@/api/schemas';
import { Button } from '@/components/Button';
import { ErrorScreen } from '@/components/ErrorScreen';
import { ErrorText, Loading } from '@/components/misc';
import { Panel } from '@/components/Panel';
import { type PathChoice, PathPicker } from '@/components/PathPicker';
import { Portrait } from '@/components/Portrait';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import type { PathId } from '@/content';
import { formatDate } from '@/lib/format';
import { useServerNow } from '@/state/clock';
import { useChoosePath, useGameState } from '@/state/game';
import { useSession } from '@/state/session';
import { space } from '@/theme';

/**
 * Choosing a path after creation:
 *   - characters from before paths make their first choice here (the app sends them here);
 *   - in the first days after choosing, a path can be changed freely ("The Calling", first stage).
 * After that the path is set; formal changes of profession come in a later version.
 */
export default function ChoosePathScreen() {
  const { session, ready } = useSession();
  const state = useGameState();
  const now = useServerNow(30_000);

  if (!ready) return <Loading />;
  if (!session) return <Redirect href="/welcome" />;
  if (state.isPending) return <Loading />;
  if (state.error) return <ErrorScreen error={state.error} onRetry={() => void state.refetch()} />;
  const c = state.data.character;
  if (!c) return <Redirect href="/create-character" />;

  const first = c.primary_path === null;
  const freeUntil = c.path_free_until ? Date.parse(c.path_free_until) : null;
  if (!first && (freeUntil === null || now >= freeUntil)) return <Redirect href="/character" />;

  return <ChoosePathForm state={state.data} first={first} />;
}

function ChoosePathForm({ state, first }: { state: GameState; first: boolean }) {
  const { t } = useTranslation();
  const choose = useChoosePath();
  const c = state.character!;
  const current: PathChoice = { primary: c.primary_path as PathId | null, secondary: c.secondary_path as PathId | null };
  const [paths, setPaths] = useState<PathChoice>(current);
  const { primary, secondary } = paths;
  const unchanged = primary === current.primary && secondary === current.secondary;
  // A change waits until the running activity is collected (the server checks this too).
  const busy = !first && !!state.activity;

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/character');
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.head}>
        <Portrait portrait={c.portrait} size={72} />
        <View style={styles.flex}>
          <T v="title">{t('pathScreen.title')}</T>
          <T v="muted">{t('pathScreen.subtitle')}</T>
        </View>
      </View>

      <Panel highlight>
        <T v="body">
          {first ? t('pathScreen.firstIntro') : t('pathScreen.changeIntro', { date: formatDate(c.path_free_until!) })}
        </T>
      </Panel>

      <PathPicker value={paths} onChange={setPaths} />

      {busy ? <T v="caption">{t('action.busy')}</T> : null}
      <ErrorText error={choose.error} />
      <Button
        title={first ? t('pathScreen.confirm') : t('pathScreen.change')}
        icon={first ? 'flag-variant-outline' : 'swap-horizontal'}
        disabled={!primary || !secondary || unchanged || busy}
        loading={choose.isPending}
        onPress={() => {
          if (!primary || !secondary) return;
          choose.mutate(
            { primaryPath: primary, secondaryPath: secondary },
            { onSuccess: () => (first ? router.replace('/adventure') : leave()) },
          );
        }}
      />
      {first ? null : <Button title={t('pathScreen.keep')} variant="ghost" icon="arrow-left" onPress={leave} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space(4) },
});
