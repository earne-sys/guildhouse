import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, radius, space } from '@/theme';

import { T } from './T';

interface Props {
  children: ReactNode;
  /** Small uppercase label above the content. */
  label?: string;
  /** Gold border for the thing that matters most on a screen. */
  highlight?: boolean;
  style?: ViewStyle;
}

export function Panel({ children, label, highlight, style }: Props) {
  return (
    <View style={[styles.panel, highlight && styles.highlight, style]}>
      {label ? <T v="label">{label}</T> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space(4),
    gap: space(3),
  },
  highlight: { borderColor: colors.gold, backgroundColor: colors.surfaceRaised },
});
