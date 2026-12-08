import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ChronicleEntry } from '@/api/schemas';
import { Button } from '@/components/Button';
import { Icon } from '@/components/icons';
import { ErrorText, Loading } from '@/components/misc';
import { T } from '@/components/T';
import { formatDate, formatTime } from '@/lib/format';
import { chronicleIcon, chronicleText } from '@/lib/text';
import { useChronicle, useGameState } from '@/state/game';
import { colors, radius, space } from '@/theme';

type Row = { kind: 'day'; key: string; day: number; date: string } | { kind: 'entry'; key: string; entry: ChronicleEntry };

/**
 * The character's personal chronicle: a permanent record built from verified
 * events. Nothing here can be edited, by the player or by the server.
 */
export default function ChronicleScreen() {
  const { t } = useTranslation();
  const { data: state } = useGameState();
  const chronicle = useChronicle();

  const rows = useMemo<Row[]>(() => {
    const created = state?.character ? Date.parse(state.character.created_at) : 0;
    const out: Row[] = [];
    let lastDay = -1;
    for (const entry of chronicle.data?.pages.flat() ?? []) {
      const day = Math.floor((Date.parse(entry.occurred_at) - created) / 86_400_000) + 1;
      if (day !== lastDay) {
        out.push({ kind: 'day', key: `day-${day}-${entry.seq}`, day, date: formatDate(entry.occurred_at) });
        lastDay = day;
      }
      out.push({ kind: 'entry', key: entry.id, entry });
    }
    return out;
  }, [chronicle.data, state?.character]);

  if (chronicle.isPending) return <Loading />;

  return (
    <SafeAreaView style={styles.safe} edges={[]}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.intro}>
            <T v="heading">{t('chronicleScreen.heading', { name: state?.character?.name ?? '' })}</T>
            <T v="muted">{t('chronicleScreen.intro')}</T>
            <ErrorText error={chronicle.error} />
          </View>
        }
        renderItem={({ item }) =>
          item.kind === 'day' ? (
            <View style={styles.day}>
              <T v="label">{t('common.day', { day: item.day })}</T>
              <T v="caption">{item.date}</T>
            </View>
          ) : (
            <View style={styles.entry}>
              <View style={styles.dot}>
                <Icon name={chronicleIcon(item.entry)} size={18} />
              </View>
              <View style={styles.entryText}>
                <T v={item.entry.type === 'words.earned' ? 'quote' : 'body'} style={item.entry.type === 'words.earned' ? styles.small : undefined}>
                  {chronicleText(item.entry)}
                </T>
                <T v="caption">{formatTime(item.entry.occurred_at)}</T>
              </View>
            </View>
          )
        }
        ListFooterComponent={
          chronicle.hasNextPage ? (
            <Button
              title={t('chronicleScreen.older')}
              variant="secondary"
              loading={chronicle.isFetchingNextPage}
              onPress={() => void chronicle.fetchNextPage()}
            />
          ) : rows.length ? (
            <T v="caption" style={styles.end}>
              {t('chronicleScreen.beginning')}
            </T>
          ) : undefined
        }
        onRefresh={() => void chronicle.refetch()}
        refreshing={chronicle.isRefetching}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  list: { padding: space(4), paddingBottom: space(10), gap: space(2), maxWidth: 560, width: '100%', alignSelf: 'center' },
  intro: { gap: space(2), marginBottom: space(2) },
  day: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space(2),
    marginTop: space(3),
    paddingBottom: space(1),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  entry: { flexDirection: 'row', gap: space(3), alignItems: 'flex-start', paddingVertical: space(1) },
  dot: {
    width: 32,
    height: 32,
    borderRadius: radius.round,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  entryText: { flex: 1, gap: 2 },
  small: { fontSize: 18, lineHeight: 23 },
  end: { textAlign: 'center', marginTop: space(4) },
});
