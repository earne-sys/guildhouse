import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorScreen } from '@/components/ErrorScreen';
import { Icon } from '@/components/icons';
import { LinkRow, Loading, Quote } from '@/components/misc';
import { Panel } from '@/components/Panel';
import { Portrait } from '@/components/Portrait';
import { Screen } from '@/components/Screen';
import { SkillRow, TitleLine } from '@/components/SkillRow';
import { T } from '@/components/T';
import { CONTENT_VERSION } from '@/content';
import { formatDate, formatNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { pathName, regionName, wordsText } from '@/lib/text';
import { useServerNow } from '@/state/clock';
import { useGameState } from '@/state/game';
import { colors, space } from '@/theme';

export default function CharacterScreen() {
  const { t } = useTranslation();
  const { data: state, error, refetch, isFetching } = useGameState();
  const now = useServerNow(60_000);

  if (error) return <ErrorScreen error={error} onRetry={() => void refetch()} />;
  if (!state?.character) return <Loading />;

  const c = state.character;
  const totalLevel = state.skills.reduce((sum, s) => sum + s.level, 0);
  const canChangePath = !!c.path_free_until && now < Date.parse(c.path_free_until);

  return (
    <Screen onRefresh={() => void refetch()} refreshing={isFetching}>
      <Panel highlight>
        <View style={styles.header}>
          <Portrait portrait={c.portrait} size={96} />
          <View style={styles.headerText}>
            <T v="title">{c.name}</T>
            {/* The active profession rank: the primary profession's current title. */}
            {c.title ? <TitleLine titleId={c.title} size="subheading" /> : null}
            {c.primary_path && c.secondary_path ? (
              <T v="caption">{t('profession.professionLine', { path: pathName(c.primary_path), secondary: pathName(c.secondary_path) })}</T>
            ) : null}
            {c.titles_hidden ? <T v="caption">{t('titlesScreen.hiddenNote')}</T> : null}
            <T v="muted">{t('character.dayIn', { day: c.day, region: regionName(c.region_id) })}</T>
          </View>
        </View>
        {c.chosen_words ? (
          <Quote>{wordsText(c.chosen_words)}</Quote>
        ) : (
          <Link href="/character/words">
            <T v="caption" style={{ color: colors.gold }}>
              {state.words.length ? t('character.chooseWords') : t('character.noWordsYet')}
            </T>
          </Link>
        )}
      </Panel>

      <View style={styles.stats}>
        <Stat icon="star-four-points-outline" label={t('character.totalLevel')} value={formatNumber(totalLevel)} />
        <Stat icon="circle-multiple" label={t('character.coins')} value={formatNumber(state.inventory.coin ?? 0)} />
        <Stat icon="trophy-variant-outline" label={t('character.achievements')} value={formatNumber(state.achievements.length)} />
      </View>

      <Panel label={t('character.skills')}>
        {state.skills.map((s) => (
          <SkillRow key={s.id} skill={s} />
        ))}
      </Panel>

      <View style={styles.links}>
        {canChangePath ? (
          <LinkRow
            href="/choose-path"
            icon="swap-horizontal"
            title={t('profession.change')}
            detail={t('profession.changeDetail', { date: formatDate(c.path_free_until!) })}
          />
        ) : null}
        <LinkRow
          href="/character/titles"
          icon="medal-outline"
          title={t('titlesScreen.title')}
          detail={t('titlesScreen.detail', { count: state.titles.length })}
        />
        <LinkRow href="/character/inventory" icon="bag-personal-outline" title={t('inventory.title')} detail={t('character.inventoryDetail')} />
        <LinkRow
          href="/character/words"
          icon="format-quote-open"
          title={t('wordsScreen.title')}
          detail={t('character.wordsDetail', { count: state.words.length })}
        />
        <LinkRow href="/character/chronicle" icon="book-open-variant" title={t('chronicleScreen.title')} detail={t('character.chronicleDetail')} />
      </View>

      <Button title={t('auth.signOut')} variant="ghost" icon="logout" onPress={() => void supabase.auth.signOut()} />
      <T v="caption" style={styles.footer}>
        {t('app.version')} · {t('character.contentVersion', { version: CONTENT_VERSION })}
      </T>
    </Screen>
  );
}

function Stat({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Icon name={icon} size={20} />
      <T v="number">{value}</T>
      <T v="caption">{label}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: space(4), alignItems: 'center' },
  headerText: { flex: 1, gap: space(1) },
  stats: { flexDirection: 'row', gap: space(3) },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: space(3),
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  links: { gap: space(2) },
  footer: { textAlign: 'center' },
});
