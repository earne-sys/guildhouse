/**
 * Theme: "Antique Gold", chosen by Burak on 8 December 2026. Warm charcoal
 * surfaces, parchment text and restrained antique gold, in the spirit of
 * GDD ch. 28 (aged parchment, antique gold, candlelit interiors).
 *
 * The seven base colours below are the chosen palette. Everything else is
 * derived from them; screens use `colors`, never hex values of their own.
 */
import type { Rarity, TitleRarity } from '@/content';

export const palette = {
  background: '#1C1B17',
  surface: '#27251F',
  primary: '#C7AB6E',
  text: '#E5DFD0',
  mutedText: '#AAA69B',
  border: '#3B3830',
} as const;

export const colors = {
  background: palette.background,
  /** Inset areas: inputs, progress tracks, rows inside a panel, the tab bar. */
  backgroundDeep: '#151410',
  surface: palette.surface,
  /** Highlighted panels sit one step above the normal surface. */
  surfaceRaised: '#312F28',
  border: palette.border,
  gold: palette.primary,
  /** Headings and numbers: the primary gold, lifted for large text on dark. */
  goldBright: '#D9C08A',
  text: palette.text,
  textMuted: palette.mutedText,
  /** Placeholders only. */
  textFaint: '#7A766C',
  /** Text on gold buttons. */
  onGold: palette.background,
  success: '#9CC48A',
  danger: '#D98A78',
  dangerBg: '#3A2724',
  ember: '#D08D57',
  locked: '#6E6A60',
} as const;

/** Rarity colours never carry meaning alone: the rarity name is always shown too. */
export const rarityColors: Record<Rarity, string> = {
  common: '#B8B09A',
  uncommon: '#9CC48A',
  rare: '#7FB2E5',
  epic: '#B999E3',
  legendary: '#E8BE62',
  mythical: '#E5896B',
  historical: '#D9CBA4',
};

/**
 * Title rarity (Profession Title System, 10 December 2026): supplementary colours for titles,
 * next to the Antique Gold palette, never instead of it. Shown with the rarity's name too.
 */
export const titleRarityColors: Record<TitleRarity, string> = {
  common: '#AAA69B',
  uncommon: '#8C9C7D',
  rare: '#849CB5',
  epic: '#AB91BB',
  legendary: '#C7AB6E',
  mythic: '#BB8070',
  ascendant: '#E5DFD0',
};

export const fonts = {
  heading: 'CormorantGaramond_700Bold',
  headingSemi: 'CormorantGaramond_600SemiBold',
  headingItalic: 'CormorantGaramond_500Medium_Italic',
} as const;

export const space = (n: number) => n * 4;

export const radius = { sm: 6, md: 10, lg: 16, round: 999 } as const;

export const type = {
  display: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 44, color: colors.goldBright },
  title: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 34, color: colors.goldBright },
  heading: { fontFamily: fonts.headingSemi, fontSize: 22, lineHeight: 26, color: colors.goldBright },
  subheading: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  caption: { fontSize: 12, lineHeight: 16, color: colors.textMuted },
  label: { fontSize: 11, lineHeight: 14, letterSpacing: 1.2, fontWeight: '700' as const, color: colors.gold, textTransform: 'uppercase' as const },
  quote: { fontFamily: fonts.headingItalic, fontSize: 21, lineHeight: 27, color: colors.text },
  /** Numbers: the heading font's old-style figures make 1 look like I. */
  number: { fontSize: 22, lineHeight: 26, fontWeight: '700' as const, color: colors.goldBright, fontVariant: ['tabular-nums'] as 'tabular-nums'[] },
} as const;

export type TextVariant = keyof typeof type;
