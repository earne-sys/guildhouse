import type { ItemDef, SkillId, ToolSlot } from './types';

const TOOL_SKILL: Record<ToolSlot, SkillId> = {
  axe: 'woodcutting',
  pickaxe: 'mining',
  rod: 'fishing',
  sickle: 'herbalism',
};

const TOOL_ICON: Record<ToolSlot, string> = {
  axe: 'axe',
  pickaxe: 'pickaxe',
  rod: 'hook',
  sickle: 'sickle',
};

/**
 * Tool tiers: worn (starter) → iron → steel → fine steel. Fine steel is the first Blacksmith-only
 * work (a primary Blacksmith at Smithing 30); Starsteel comes with the Iron Mountains.
 */
const TIERS = [
  { prefix: 'worn', tier: 0, timeFactor: 1.0, useLevel: 1, value: 0, rarity: 'common', color: '#A88B67' },
  { prefix: 'iron', tier: 1, timeFactor: 0.8, useLevel: 5, value: 20, rarity: 'common', color: '#B7C0C6' },
  { prefix: 'steel', tier: 2, timeFactor: 0.65, useLevel: 20, value: 60, rarity: 'uncommon', color: '#D7E3EA' },
  { prefix: 'fine', tier: 3, timeFactor: 0.55, useLevel: 30, value: 150, rarity: 'rare', color: '#E6D9AE' },
] as const;

const SLOTS: ToolSlot[] = ['axe', 'pickaxe', 'rod', 'sickle'];

const TOOLS: ItemDef[] = TIERS.flatMap((t) =>
  SLOTS.map(
    (slot): ItemDef => ({
      id: `${t.prefix}_${slot}`,
      category: 'tool',
      stackable: false,
      rarity: t.rarity,
      value: t.value,
      icon: TOOL_ICON[slot],
      color: t.color,
      tool: { slot, tier: t.tier, timeFactor: t.timeFactor, useSkill: TOOL_SKILL[slot], useLevel: t.useLevel },
    }),
  ),
);

export const ITEMS: ItemDef[] = [
  // Woodcutting
  { id: 'birch_log', category: 'log', stackable: true, rarity: 'common', value: 1, icon: 'pine-tree', color: '#E8DCC0' },
  { id: 'ash_log', category: 'log', stackable: true, rarity: 'common', value: 2, icon: 'pine-tree', color: '#C4A57B' },
  { id: 'oak_log', category: 'log', stackable: true, rarity: 'common', value: 4, icon: 'tree', color: '#9A7550' },
  { id: 'heartwood', category: 'log', stackable: true, rarity: 'rare', value: 40, icon: 'tree-outline', color: '#B07A4A' },
  // Mining
  { id: 'stone', category: 'stone', stackable: true, rarity: 'common', value: 1, icon: 'cube-outline', color: '#B3B2A8' },
  { id: 'iron_ore', category: 'ore', stackable: true, rarity: 'common', value: 2, icon: 'diamond-stone', color: '#C07C5E' },
  { id: 'coal', category: 'ore', stackable: true, rarity: 'common', value: 3, icon: 'hexagon-multiple-outline', color: '#8C8C8C' },
  { id: 'rough_garnet', category: 'gem', stackable: true, rarity: 'rare', value: 70, icon: 'diamond-outline', color: '#C9606A' },
  // Fishing
  { id: 'perch', category: 'fish', stackable: true, rarity: 'common', value: 1, icon: 'fish', color: '#A9C77F' },
  { id: 'trout', category: 'fish', stackable: true, rarity: 'common', value: 3, icon: 'fish', color: '#D2A77E' },
  { id: 'pike', category: 'fish', stackable: true, rarity: 'common', value: 5, icon: 'fish', color: '#86AD95' },
  { id: 'golden_riverfish', category: 'fish', stackable: true, rarity: 'epic', value: 150, icon: 'fish', color: '#E8C35C' },
  { id: 'old_boot', category: 'junk', stackable: true, rarity: 'common', value: 0, icon: 'shoe-formal', color: '#8E6A4A' },
  // Herbalism
  { id: 'yarrow', category: 'herb', stackable: true, rarity: 'common', value: 1, icon: 'flower-outline', color: '#EDE6CC' },
  { id: 'comfrey', category: 'herb', stackable: true, rarity: 'common', value: 3, icon: 'leaf', color: '#95C46E' },
  { id: 'silverleaf', category: 'herb', stackable: true, rarity: 'common', value: 5, icon: 'leaf-circle', color: '#CBD8D4' },
  { id: 'moonpetal', category: 'herb', stackable: true, rarity: 'rare', value: 60, icon: 'flower-tulip', color: '#BEABE6' },
  // Exploration
  { id: 'coin', category: 'currency', stackable: true, rarity: 'common', value: 1, icon: 'circle-multiple', color: '#D9B95B' },
  { id: 'map_fragment', category: 'map', stackable: true, rarity: 'uncommon', value: 12, icon: 'map-outline', color: '#DDCFAD' },
  { id: 'carved_bird', category: 'curio', stackable: true, rarity: 'uncommon', value: 25, icon: 'bird', color: '#C9A27A' },
  { id: 'rusted_brooch', category: 'curio', stackable: true, rarity: 'uncommon', value: 30, icon: 'shield-half-full', color: '#B0715B' },
  { id: 'ancient_arrowhead', category: 'curio', stackable: true, rarity: 'uncommon', value: 35, icon: 'arrow-projectile', color: '#A9B1B6' },
  { id: 'cracked_signet', category: 'curio', stackable: true, rarity: 'rare', value: 80, icon: 'ring', color: '#D9B95B' },
  { id: 'silver_locket', category: 'curio', stackable: true, rarity: 'rare', value: 120, icon: 'necklace', color: '#D7E3EA' },
  // Smithing
  { id: 'iron_bar', category: 'bar', stackable: true, rarity: 'common', value: 6, icon: 'gold', color: '#B7C0C6' },
  { id: 'steel_bar', category: 'bar', stackable: true, rarity: 'common', value: 16, icon: 'gold', color: '#D7E3EA' },
  ...TOOLS,
];
