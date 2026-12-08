import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, space } from '@/theme';

interface Props {
  children: ReactNode;
  /** Scrolls by default; pass false for screens that manage their own lists. */
  scroll?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  contentStyle?: ViewStyle;
  /** Safe-area edges to pad. Tab screens skip the bottom (the tab bar handles it). */
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
}

export function Screen({ children, scroll = true, onRefresh, refreshing = false, contentStyle, edges = ['top'] }: Props) {
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, contentStyle]}
          refreshControl={
            onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold} /> : undefined
          }
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.inner}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, contentStyle]}>
          <View style={[styles.inner, styles.fill]}>{children}</View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: space(4), paddingBottom: space(10), alignItems: 'center' },
  // Comfortable reading width on tablets and the web.
  inner: { width: '100%', maxWidth: 560, gap: space(4) },
  fill: { flex: 1 },
});
