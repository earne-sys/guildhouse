import type { ActionDef, CraftActionDef, DropDef, GatherActionDef, SkillId, ToolSlot } from './types';

const STANDARD = { perLevel: 0.01, max: 0.95 };

function gather(
  id: string,
  skillId: SkillId,
  toolSlot: ToolSlot | null,
  levelReq: number,
  seconds: number,
  xp: number,
  successBase: number,
  drops: DropDef[],
  sortOrder: number,
): GatherActionDef {
  return {
    id,
    kind: 'gather',
    skillId,
    regionId: 'greenlands',
    toolSlot,
    levelReq,
    seconds,
    xp,
    success: { base: successBase, ...STANDARD },
    drops,
    sortOrder,
  };
}

const main = (itemId: string, weight: number, qtyMin = 1, qtyMax = qtyMin): DropDef => ({
  itemId,
  mode: 'main',
  weight,
  qtyMin,
  qtyMax,
});

const bonus = (itemId: string, chance: number): DropDef => ({ itemId, mode: 'bonus', chance, qtyMin: 1, qtyMax: 1 });

/**
 * Specialist work. 'any': the skill must be the character's primary profession or secondary
 * specialisation. 'primary': only their primary profession will do.
 */
const only = <A extends ActionDef>(specialist: 'primary' | 'any', action: A): A => ({ ...action, specialist });

function craft(
  id: string,
  levelReq: number,
  seconds: number,
  xp: number,
  inputs: [string, number][],
  output: string,
  sortOrder: number,
): CraftActionDef {
  return {
    id,
    kind: 'craft',
    skillId: 'smithing',
    regionId: 'greenlands',
    levelReq,
    seconds,
    xp,
    inputs: inputs.map(([itemId, qty]) => ({ itemId, qty })),
    outputs: [{ itemId: output, qty: 1 }],
    sortOrder,
  };
}

/**
 * Greenlands activities. With a worn tool at the required level, a gathering
 * action yields roughly 20–30 items per hour; better tools and levels raise that.
 */
export const ACTIONS: ActionDef[] = [
  // Woodcutting
  gather('chop_birch', 'woodcutting', 'axe', 1, 90, 8, 0.6, [main('birch_log', 100)], 101),
  gather('chop_ash', 'woodcutting', 'axe', 12, 120, 18, 0.55, [main('ash_log', 100)], 102),
  gather('chop_oak', 'woodcutting', 'axe', 25, 150, 34, 0.5, [main('oak_log', 100)], 103),
  only(
    'any',
    gather('chop_old_growth', 'woodcutting', 'axe', 15, 140, 26, 0.5, [main('ash_log', 70), main('oak_log', 30), bonus('heartwood', 0.03)], 104),
  ),

  // Mining
  gather('mine_stone', 'mining', 'pickaxe', 1, 80, 7, 0.6, [main('stone', 100)], 201),
  gather('mine_iron', 'mining', 'pickaxe', 5, 110, 14, 0.55, [main('iron_ore', 100)], 202),
  gather('mine_coal', 'mining', 'pickaxe', 15, 130, 24, 0.5, [main('coal', 100)], 203),
  only(
    'any',
    gather('mine_deep_vein', 'mining', 'pickaxe', 15, 140, 27, 0.5, [main('iron_ore', 60), main('coal', 40), bonus('rough_garnet', 0.02)], 204),
  ),

  // Fishing: the river has a sense of humour
  gather('fish_perch', 'fishing', 'rod', 1, 85, 8, 0.55, [main('perch', 95), main('old_boot', 5)], 301),
  gather('fish_trout', 'fishing', 'rod', 10, 115, 17, 0.5, [main('trout', 90), main('perch', 5), main('old_boot', 5)], 302),
  gather(
    'fish_pike',
    'fishing',
    'rod',
    25,
    145,
    33,
    0.45,
    [main('pike', 90), main('trout', 6), main('old_boot', 4), bonus('golden_riverfish', 0.002)],
    303,
  ),
  only(
    'any',
    gather(
      'fish_night_waters',
      'fishing',
      'rod',
      15,
      135,
      26,
      0.45,
      [main('trout', 70), main('pike', 25), main('old_boot', 5), bonus('golden_riverfish', 0.008)],
      304,
    ),
  ),

  // Herbalism
  gather('gather_yarrow', 'herbalism', 'sickle', 1, 80, 7, 0.65, [main('yarrow', 100)], 401),
  gather('gather_comfrey', 'herbalism', 'sickle', 12, 115, 17, 0.55, [main('comfrey', 100)], 402),
  gather(
    'gather_silverleaf',
    'herbalism',
    'sickle',
    25,
    145,
    32,
    0.5,
    [main('silverleaf', 100), bonus('moonpetal', 0.004)],
    403,
  ),
  only(
    'any',
    gather(
      'gather_moonlit_glade',
      'herbalism',
      'sickle',
      15,
      135,
      25,
      0.5,
      [main('comfrey', 60), main('silverleaf', 40), bonus('moonpetal', 0.015)],
      404,
    ),
  ),

  // Exploration: slower searches, more valuable finds
  gather(
    'explore_meadows',
    'exploration',
    null,
    1,
    300,
    28,
    0.7,
    [main('coin', 75, 1, 3), main('map_fragment', 25), bonus('carved_bird', 0.02), bonus('rusted_brooch', 0.015)],
    501,
  ),
  gather(
    'explore_old_road',
    'exploration',
    null,
    12,
    360,
    55,
    0.65,
    [
      main('coin', 65, 2, 5),
      main('map_fragment', 35),
      bonus('ancient_arrowhead', 0.02),
      bonus('rusted_brooch', 0.015),
      bonus('cracked_signet', 0.004),
    ],
    502,
  ),
  gather(
    'explore_watchtower',
    'exploration',
    null,
    25,
    420,
    95,
    0.6,
    [
      main('coin', 60, 3, 8),
      main('map_fragment', 40, 1, 2),
      bonus('ancient_arrowhead', 0.02),
      bonus('cracked_signet', 0.01),
      bonus('silver_locket', 0.005),
    ],
    503,
  ),
  only(
    'any',
    gather(
      'explore_barrow',
      'exploration',
      null,
      15,
      400,
      70,
      0.6,
      [
        main('coin', 60, 2, 6),
        main('map_fragment', 40),
        bonus('ancient_arrowhead', 0.03),
        bonus('cracked_signet', 0.012),
        bonus('silver_locket', 0.006),
      ],
      504,
    ),
  ),

  // Smithing: the GDD's chain, ore → bars → tools → faster gathering (ch. 7)
  craft('smelt_iron_bar', 1, 60, 20, [['iron_ore', 2], ['birch_log', 1]], 'iron_bar', 601),
  craft('forge_iron_rod', 3, 240, 45, [['iron_bar', 1], ['birch_log', 2]], 'iron_rod', 602),
  craft('forge_iron_sickle', 4, 240, 45, [['iron_bar', 1], ['birch_log', 1]], 'iron_sickle', 603),
  craft('forge_iron_axe', 6, 300, 75, [['iron_bar', 2], ['birch_log', 2]], 'iron_axe', 604),
  craft('forge_iron_pickaxe', 8, 360, 100, [['iron_bar', 3], ['birch_log', 2]], 'iron_pickaxe', 605),
  craft('smelt_steel_bar', 20, 90, 40, [['iron_bar', 1], ['coal', 2]], 'steel_bar', 606),
  craft('forge_steel_rod', 22, 300, 110, [['steel_bar', 1], ['ash_log', 2]], 'steel_rod', 607),
  craft('forge_steel_sickle', 23, 300, 115, [['steel_bar', 1], ['ash_log', 1]], 'steel_sickle', 608),
  craft('forge_steel_axe', 25, 420, 180, [['steel_bar', 2], ['ash_log', 2]], 'steel_axe', 609),
  craft('forge_steel_pickaxe', 27, 480, 230, [['steel_bar', 3], ['ash_log', 2]], 'steel_pickaxe', 610),
  // Fine steel: Blacksmiths only (primary profession), the first step towards masterwork
  only('primary', craft('forge_fine_rod', 30, 480, 320, [['steel_bar', 2], ['oak_log', 2]], 'fine_rod', 611)),
  only('primary', craft('forge_fine_sickle', 31, 480, 330, [['steel_bar', 2], ['oak_log', 1]], 'fine_sickle', 612)),
  only('primary', craft('forge_fine_axe', 33, 600, 420, [['steel_bar', 3], ['oak_log', 2]], 'fine_axe', 613)),
  only('primary', craft('forge_fine_pickaxe', 35, 660, 480, [['steel_bar', 4], ['oak_log', 2]], 'fine_pickaxe', 614)),
];
