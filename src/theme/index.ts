/**
 * Visual language from GDD ch. 28: textured timber, aged parchment, restrained
 * antique gold, forest greens, iron greys, candlelit interiors.
 * The six base colours are the GDD's sample palette.
 */
import type { Rarity } from '@/content';

export const palette = {
  forest: '#19231D',
  moss: '#303E31',
  gold: '#B49A60',
  parchment: '#DDCFAD',
  oak: '#51362A',
  iron: '#32383C',
} as const;

export const colors = {
  background: palette.forest,
  backgroundDeep: '#121A15',
  surface: '#243026',
  surfaceRaised: palette.moss,
  border: '#3E4D3F',
  gold: palette.gold,
  goldBright: '#D8BE7E',
  text: palette.parchment,
  textMuted: '#A99F86',
  textFaint: '#7D7764',
  onGold: '#1B1710',
  oak: palette.oak,
  iron: palette.iron,
  success: '#9CC48A',
  danger: '#D98A78',
  ember: '#D08D57',
  locked: '#6F6A5C',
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
