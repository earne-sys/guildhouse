import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space } from '@/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface Props {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  small?: boolean;
  accessibilityHint?: string;
}

export function Button({ title, onPress, variant = 'primary', disabled, loading, icon, small, accessibilityHint }: Props) {
  const inactive = disabled || loading;
  const fg = variant === 'primary' ? colors.onGold : variant === 'danger' ? colors.danger : colors.goldBright;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        small && styles.small,
        styles[variant],
        pressed && !inactive && styles.pressed,
        inactive && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <MaterialCommunityIcons name={icon} size={small ? 16 : 18} color={fg} /> : null}
          <Text style={[styles.text, small && styles.smallText, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: space(5),
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  small: { minHeight: 36, paddingHorizontal: space(3) },
  primary: { backgroundColor: colors.gold, borderColor: colors.goldBright },
  secondary: { backgroundColor: 'transparent', borderColor: colors.gold },
  ghost: { backgroundColor: 'transparent', borderColor: 'transparent' },
  danger: { backgroundColor: 'transparent', borderColor: colors.danger },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.45 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  text: { fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },
  smallText: { fontSize: 14 },
});
