/**
 * Layered character portrait (original placeholder art in the GDD palette).
 * Options are indices; the server checks they are in range
 * (game_config.portrait_options), so the two must change together.
 */
import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';

import type { Portrait as PortraitData } from '@/api/schemas';
import { colors } from '@/theme';

export const SKIN = ['#F1D3B3', '#E2B48E', '#C68E64', '#A0694A', '#7A4E36', '#5A3826'];
export const HAIR_COLOR = ['#2B2118', '#5A3B22', '#8A5A2B', '#C9A25A', '#A9522E', '#9A9A94', '#E6E0D0'];
export const CLOAK = ['#3F5A3A', '#6B4A35', '#7A2E2A', '#2E3D5C', '#5A5F63', '#9A7A35'];
export const HAIR_STYLES = ['bald', 'cropped', 'swept', 'long', 'bun', 'hood', 'curls'] as const;
export const BEARD_STYLES = ['none', 'stubble', 'short', 'long', 'moustache'] as const;

const pick = <T,>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length]!;

function darker(hex: string, amount = 0.18): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.round(v * (1 - amount)));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function Hair({ style, color, cloak }: { style: (typeof HAIR_STYLES)[number]; color: string; cloak: string }) {
  switch (style) {
    case 'cropped':
      return <Path d="M33 41 C32 26 42 19 50 19 C58 19 68 26 67 41 C63 33 57 29 50 29 C43 29 37 33 33 41 Z" fill={color} />;
    case 'swept':
      return (
        <Path
          d="M32 43 C29 25 43 16 55 18 C65 20 71 30 68 43 C65 35 60 30 53 31 C46 32 41 29 37 33 C34 36 33 39 32 43 Z"
          fill={color}
        />
      );
    case 'long':
      return (
        <Path
          d="M31 64 C27 42 29 22 50 19 C71 22 73 42 69 64 L63 64 C65 50 64 37 60 32 C55 28 45 28 40 32 C36 37 35 50 37 64 Z"
          fill={color}
        />
      );
    case 'bun':
      return (
        <G>
          <Circle cx={50} cy={17} r={7} fill={color} />
          <Path d="M33 41 C32 26 42 20 50 20 C58 20 68 26 67 41 C63 33 57 30 50 30 C43 30 37 33 33 41 Z" fill={color} />
        </G>
      );
    case 'hood':
      return (
        <G>
          <Path
            d="M27 66 C24 40 33 14 50 13 C67 14 76 40 73 66 L66 66 C68 48 64 32 50 28 C36 32 32 48 34 66 Z"
            fill={cloak}
          />
          <Path d="M34 66 C32 48 36 32 50 28 C64 32 68 48 66 66" fill="none" stroke={darker(cloak, 0.35)} strokeWidth={1.5} />
        </G>
      );
    case 'curls':
      return (
        <G fill={color}>
          <Circle cx={36} cy={33} r={6} />
          <Circle cx={42} cy={25} r={6.5} />
          <Circle cx={50} cy={22} r={7} />
          <Circle cx={58} cy={25} r={6.5} />
          <Circle cx={64} cy={33} r={6} />
          <Circle cx={34} cy={41} r={4.5} />
          <Circle cx={66} cy={41} r={4.5} />
        </G>
      );
    default:
      return null;
  }
}

function Beard({ style, color }: { style: (typeof BEARD_STYLES)[number]; color: string }) {
  const moustache = (
    <Path d="M42 53 C45 50 49 51 50 52.5 C51 51 55 50 58 53 C55 54.5 52 54.5 50 54 C48 54.5 45 54.5 42 53 Z" fill={color} />
  );
  switch (style) {
    case 'stubble':
      return (
        <Path
          d="M36 47 C38 60 44 64 50 64 C56 64 62 60 64 47 C60 55 55 58 50 58 C45 58 40 55 36 47 Z"
          fill={color}
          opacity={0.35}
        />
      );
    case 'short':
      return (
        <G>
          <Path d="M35 46 C36 62 43 67 50 67 C57 67 64 62 65 46 C61 55 56 57 50 57 C44 57 39 55 35 46 Z" fill={color} />
          {moustache}
        </G>
      );
    case 'long':
      return (
        <G>
          <Path d="M35 46 C35 66 42 79 50 81 C58 79 65 66 65 46 C61 55 56 57 50 57 C44 57 39 55 35 46 Z" fill={color} />
          {moustache}
        </G>
      );
    case 'moustache':
      return moustache;
    default:
      return null;
  }
}

export function Portrait({ portrait, size = 96 }: { portrait: PortraitData; size?: number }) {
  const skin = pick(SKIN, portrait.skin);
  const hairColor = pick(HAIR_COLOR, portrait.hairColor);
  const cloak = pick(CLOAK, portrait.cloak);
  const hair = pick(HAIR_STYLES, portrait.hair);
  const beard = pick(BEARD_STYLES, portrait.beard);
  const clipId = `portrait-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityRole="image">
      <Defs>
        <ClipPath id={clipId}>
          <Circle cx={50} cy={50} r={48.2} />
        </ClipPath>
      </Defs>
      <Circle cx={50} cy={50} r={49} fill={colors.backgroundDeep} />
      <G clipPath={`url(#${clipId})`}>
        {/* cloak and shoulders */}
        <Path d="M12 100 C16 78 33 69 50 69 C67 69 84 78 88 100 Z" fill={cloak} />
        <Path d="M38 72 L50 86 L62 72" fill="none" stroke={darker(cloak, 0.35)} strokeWidth={2} />
        <Circle cx={50} cy={80} r={3} fill={colors.gold} />
        {/* neck, ears, head */}
        <Rect x={44} y={56} width={12} height={14} rx={4} fill={darker(skin, 0.12)} />
        <Ellipse cx={33.5} cy={45} rx={3.5} ry={5} fill={darker(skin, 0.08)} />
        <Ellipse cx={66.5} cy={45} rx={3.5} ry={5} fill={darker(skin, 0.08)} />
        <Ellipse cx={50} cy={43} rx={17} ry={20} fill={skin} />
        {/* face */}
        <Path d="M40 38.5 L46 37.5 M54 37.5 L60 38.5" stroke={darker(hairColor, 0.1)} strokeWidth={1.6} strokeLinecap="round" />
        <Circle cx={43.5} cy={43} r={1.7} fill="#2A211A" />
        <Circle cx={56.5} cy={43} r={1.7} fill="#2A211A" />
        <Path d="M50 45 L48.6 50 L51 50.6" fill="none" stroke={darker(skin, 0.25)} strokeWidth={1} />
        <Path d="M46 55.5 Q50 57.5 54 55.5" fill="none" stroke={darker(skin, 0.4)} strokeWidth={1.2} strokeLinecap="round" />
        <Beard style={beard} color={hairColor} />
        <Hair style={hair} color={hairColor} cloak={cloak} />
      </G>
      <Circle cx={50} cy={50} r={49} fill="none" stroke={colors.gold} strokeWidth={1.5} />
    </Svg>
  );
}
