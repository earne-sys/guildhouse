import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';

/** An on/off switch in the theme's colours (the platform switch ignores them on the web). */
export function Toggle({
  value,
  onChange,
  label,
  disabled,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      aria-checked={value}
      disabled={disabled}
      onPress={() => onChange(!value)}
      hitSlop={8}
      style={[styles.track, value && styles.trackOn, disabled && styles.disabled]}
    >
      <View style={[styles.knob, value && styles.knobOn]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: radius.round,
    backgroundColor: colors.border,
    padding: 3,
    justifyContent: 'center',
  },
  trackOn: { backgroundColor: colors.gold },
  knob: { width: 22, height: 22, borderRadius: radius.round, backgroundColor: colors.textMuted },
  knobOn: { alignSelf: 'flex-end', backgroundColor: colors.text },
  disabled: { opacity: 0.5 },
});
