import type { RegionDef, SkillDef } from './types';

export const REGIONS: RegionDef[] = [{ id: 'greenlands', sortOrder: 1 }];

/** The GDD's MVP professions (ch. 4) plus Herbalism. Smithing is the crafting skill. */
export const SKILLS: SkillDef[] = [
  { id: 'woodcutting', kind: 'gathering', sortOrder: 1, maxLevel: 99, toolSlot: 'axe', icon: 'axe', color: '#9DBB7A' },
  { id: 'mining', kind: 'gathering', sortOrder: 2, maxLevel: 99, toolSlot: 'pickaxe', icon: 'pickaxe', color: '#A9B1B6' },
  { id: 'fishing', kind: 'gathering', sortOrder: 3, maxLevel: 99, toolSlot: 'rod', icon: 'fish', color: '#7FAFCF' },
  { id: 'herbalism', kind: 'gathering', sortOrder: 4, maxLevel: 99, toolSlot: 'sickle', icon: 'sprout', color: '#8CC48C' },
  { id: 'exploration', kind: 'gathering', sortOrder: 5, maxLevel: 99, toolSlot: null, icon: 'compass-outline', color: '#D9B46A' },
  { id: 'smithing', kind: 'crafting', sortOrder: 6, maxLevel: 99, toolSlot: null, icon: 'anvil', color: '#D08D57' },
];
