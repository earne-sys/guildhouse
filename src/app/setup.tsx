import { useTranslation } from 'react-i18next';

import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';

/** Shown when .env is missing, instead of a confusing crash. */
export default function Setup() {
  const { t } = useTranslation();
  return (
    <Screen edges={['top', 'bottom']}>
      <T v="display">{t('app.title')}</T>
      <Panel label={t('setup.label')}>
        <T v="body">{t('setup.body')}</T>
        <T v="muted">{t('setup.local')}</T>
        <T v="caption" selectable>
          EXPO_PUBLIC_SUPABASE_URL=…{'\n'}EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=…
        </T>
        <T v="muted">{t('setup.restart')}</T>
      </Panel>
    </Screen>
  );
}
