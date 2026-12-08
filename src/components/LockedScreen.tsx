import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme';

import { Icon } from './icons';
import { Pill } from './misc';
import { Panel } from './Panel';
import { Screen } from './Screen';
import { T } from './T';

/** A tab that opens in a later version of the app, labelled with that version. */
export function LockedScreen({ tab, icon }: { tab: 'guild' | 'tavern' | 'world'; icon: string }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <View style={styles.hero}>
        <Icon name={icon} size={64} color={colors.locked} />
        <T v="title" style={styles.center}>
          {t(`locked.${tab}.title`)}
        </T>
        <Pill center text={t('common.comingIn', { version: t(`locked.${tab}.version`) })} />
      </View>
      <Panel>
        <T v="body">{t(`locked.${tab}.body`)}</T>
        <View style={styles.row}>
          <Icon name="lock-outline" size={18} color={colors.textMuted} />
          <T v="caption">{t('locked.note')}</T>
        </View>
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space(3), marginTop: space(10), marginBottom: space(2) },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: space(2), alignItems: 'center' },
});
