import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';

interface Props {
  /** 0 to 1 */
  value: number;
  color?: string;
  height?: number;
  accessibilityLabel?: string;
}

export function ProgressBar({ value, color = colors.gold, height = 8, accessibilityLabel }: Props) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[styles.track, { height }]}
    >
      <View style={[styles.fill, { width: `${clamped * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', backgroundColor: colors.backgroundDeep, borderRadius: radius.round, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.round },
});
