import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { getItem, getSkill } from '@/content';
import { colors, radius, rarityColors } from '@/theme';

type GlyphName = keyof typeof MaterialCommunityIcons.glyphMap;

/** Content stores icon names as plain strings; tests check they exist in the set. */
export const glyph = (name: string) => name as GlyphName;

/**
 * Placeholder item art: an icon tinted with the item's colour, framed by its
 * rarity colour. Hand-painted icons (GDD ch. 28) can replace this one component.
 */
export function ItemIcon({ itemId, size = 40 }: { itemId: string; size?: number }) {
  const item = getItem(itemId);
  const border = item ? rarityColors[item.rarity] : colors.border;
  return (
    <View
      style={[styles.tile, { width: size, height: size, borderColor: border, borderRadius: size > 32 ? radius.md : radius.sm }]}
      accessible={false}
    >
      <MaterialCommunityIcons name={glyph(item?.icon ?? 'help')} size={size * 0.6} color={item?.color ?? colors.textMuted} />
    </View>
  );
}

export function SkillIcon({ skillId, size = 36 }: { skillId: string; size?: number }) {
  const skill = getSkill(skillId);
  return (
    <View style={[styles.skill, { width: size, height: size, borderColor: skill?.color ?? colors.border }]} accessible={false}>
      <MaterialCommunityIcons name={glyph(skill?.icon ?? 'help')} size={size * 0.55} color={skill?.color ?? colors.text} />
    </View>
  );
}

export function Icon({ name, size = 20, color = colors.gold }: { name: string; size?: number; color?: string }) {
  return <MaterialCommunityIcons name={glyph(name)} size={size} color={color} />;
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.backgroundDeep,
    borderWidth: 1.5,
  },
  skill: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.round,
    borderWidth: 1.5,
    backgroundColor: colors.backgroundDeep,
  },
});
