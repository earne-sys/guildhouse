import { useTranslation } from 'react-i18next';

import type { GameError } from '@/api/errors';
import { supabase } from '@/lib/supabase';

import { Button } from './Button';
import { ErrorText } from './misc';
import { Panel } from './Panel';
import { Screen } from './Screen';
import { T } from './T';

export function ErrorScreen({ error, onRetry }: { error: GameError | Error; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen edges={['top', 'bottom']}>
      <T v="title">{t('errorScreen.title')}</T>
      <Panel>
        <ErrorText error={error} />
        <T v="muted">{t('errorScreen.body')}</T>
        <Button title={t('common.retry')} onPress={onRetry} icon="refresh" />
        <Button title={t('auth.signOut')} variant="ghost" onPress={() => void supabase.auth.signOut()} />
      </Panel>
    </Screen>
  );
}
