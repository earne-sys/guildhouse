import { type Href, router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { GameError } from '@/api/errors';
import { colors, radius, space } from '@/theme';

import { Icon, ItemIcon } from './icons';
import { T } from './T';
import { itemName } from '@/lib/text';
import { formatNumber } from '@/lib/format';

/** A tappable row that navigates somewhere. */
export function LinkRow({ href, icon, title, detail }: { href: Href; icon: string; title: string; detail?: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} />
      <View style={styles.flex}>
        <T v="subheading">{title}</T>
        {detail ? <T v="caption">{detail}</T> : null}
      </View>
      <Icon name="chevron-right" size={22} color={colors.textMuted} />
    </Pressable>
  );
}

/** One item with its icon, name and an amount. */
export function ItemLine({
  itemId,
  qty,
  note,
  sign,
  right,
}: {
  itemId: string;
  qty: number;
  note?: string;
  sign?: boolean;
  /** Replaces the amount on the right, e.g. "3 / 4". */
  right?: ReactNode;
}) {
  return (
    <View style={styles.itemLine}>
      <ItemIcon itemId={itemId} size={36} />
      <View style={styles.flex}>
        <T v="body">{itemName(itemId)}</T>
        {note ? <T v="caption">{note}</T> : null}
      </View>
      {right ?? (
        <T v="subheading">
          {sign && qty > 0 ? '+' : ''}
          {formatNumber(qty)}
        </T>
      )}
    </View>
  );
}

/** Earned Words, shown as the character's own speech. */
export function Quote({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <View style={styles.quote}>
      <T v="quote">“{children}”</T>
      {caption ? <T v="caption">{caption}</T> : null}
    </View>
  );
}

export function ErrorText({ error }: { error: GameError | Error | null | undefined }) {
  const { t } = useTranslation();
  if (!error) return null;
  const code = 'code' in error ? (error as GameError).code : 'UNKNOWN';
  return (
    <View style={styles.error} accessibilityRole="alert">
      <Icon name="alert-circle-outline" size={18} color={colors.danger} />
      <T v="body" style={styles.errorText}>
        {t(`errors.${code}`, { defaultValue: t('errors.UNKNOWN') })}
      </T>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.gold} size="large" />
      <T v="muted">{label ?? t('common.loading')}</T>
    </View>
  );
}

/** Marks a screen that Burak builds himself (see docs/your-turn.md). */
export function YourTurn({ task, children }: { task: string; children?: ReactNode }) {
  return (
    <View style={styles.todo}>
      <T v="label" style={{ color: colors.ember }}>
        Your turn · {task}
      </T>
      <T v="caption">This screen is a working stub. Build the real one by following docs/your-turn.md.</T>
      {children}
    </View>
  );
}

export function Pill({ text, color = colors.gold, center }: { text: string; color?: string; center?: boolean }) {
  return (
    <View style={[styles.pill, { borderColor: color }, center && { alignSelf: 'center' }]}>
      <T v="caption" style={{ color }}>
        {text}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(3),
    paddingHorizontal: space(4),
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 56,
  },
  pressed: { opacity: 0.8 },
  itemLine: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  quote: {
    borderLeftWidth: 3,
    borderLeftColor: colors.gold,
    paddingLeft: space(3),
    paddingVertical: space(1),
    gap: space(1),
  },
  error: {
    flexDirection: 'row',
    gap: space(2),
    alignItems: 'flex-start',
    padding: space(3),
    borderRadius: radius.sm,
    backgroundColor: colors.dangerBg,
  },
  errorText: { color: colors.danger, flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space(3), padding: space(8) },
  todo: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.ember,
    borderRadius: radius.md,
    padding: space(3),
    gap: space(1),
  },
  pill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.round,
    paddingHorizontal: space(2),
    paddingVertical: 2,
  },
});
