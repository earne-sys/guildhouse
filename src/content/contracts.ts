import type { ContractDef } from './types';

/**
 * Village contracts in Eldenford, the Greenlands starter village. NPC work
 * gives resources a use before guilds and trading exist (GDD ch. 7).
 * Rewards are roughly 1.5× the items' reference value.
 */
export const CONTRACTS: ContractDef[] = [
  { id: 'firewood_for_the_mill', giver: 'wenna', itemId: 'birch_log', qty: 20, rewardCoins: 30, skillId: 'woodcutting', minLevel: 1, weight: 10 },
  { id: 'barrel_staves', giver: 'garrick', itemId: 'ash_log', qty: 15, rewardCoins: 45, skillId: 'woodcutting', minLevel: 12, weight: 10 },
  { id: 'bridge_timbers', giver: 'reeve', itemId: 'oak_log', qty: 10, rewardCoins: 60, skillId: 'woodcutting', minLevel: 25, weight: 10 },
  { id: 'mend_the_well', giver: 'reeve', itemId: 'stone', qty: 25, rewardCoins: 35, skillId: 'mining', minLevel: 1, weight: 10 },
  { id: 'ore_for_the_forge', giver: 'hilde', itemId: 'iron_ore', qty: 15, rewardCoins: 45, skillId: 'mining', minLevel: 5, weight: 10 },
  { id: 'coal_for_the_forge', giver: 'hilde', itemId: 'coal', qty: 12, rewardCoins: 55, skillId: 'mining', minLevel: 15, weight: 10 },
  { id: 'harvest_supper', giver: 'bram', itemId: 'perch', qty: 20, rewardCoins: 30, skillId: 'fishing', minLevel: 1, weight: 10 },
  { id: 'trout_for_the_inn', giver: 'bram', itemId: 'trout', qty: 12, rewardCoins: 55, skillId: 'fishing', minLevel: 10, weight: 10 },
  { id: 'pike_for_the_feast', giver: 'reeve', itemId: 'pike', qty: 5, rewardCoins: 40, skillId: 'fishing', minLevel: 25, weight: 10 },
  { id: 'boot_for_the_scarecrow', giver: 'edda', itemId: 'old_boot', qty: 1, rewardCoins: 10, skillId: 'fishing', minLevel: 1, weight: 4 },
  { id: 'yarrow_for_the_healer', giver: 'maren', itemId: 'yarrow', qty: 15, rewardCoins: 25, skillId: 'herbalism', minLevel: 1, weight: 10 },
  { id: 'comfrey_poultices', giver: 'maren', itemId: 'comfrey', qty: 10, rewardCoins: 45, skillId: 'herbalism', minLevel: 12, weight: 10 },
  { id: 'silverleaf_tonic', giver: 'maren', itemId: 'silverleaf', qty: 6, rewardCoins: 50, skillId: 'herbalism', minLevel: 25, weight: 10 },
  { id: 'fragments_for_the_cartographer', giver: 'ysolde', itemId: 'map_fragment', qty: 3, rewardCoins: 55, skillId: 'exploration', minLevel: 1, weight: 10 },
  { id: 'hoops_for_the_cooper', giver: 'garrick', itemId: 'iron_bar', qty: 8, rewardCoins: 75, skillId: 'smithing', minLevel: 1, weight: 10 },
  { id: 'steel_for_the_reeve', giver: 'reeve', itemId: 'steel_bar', qty: 4, rewardCoins: 95, skillId: 'smithing', minLevel: 20, weight: 10 },
];
