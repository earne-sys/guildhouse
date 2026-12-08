/**
 * INVENTORY: Burak's screen (docs/your-turn.md, Task 2).
 *
 * This stub works, but it's plain on purpose. Everything you need is ready:
 *   - state.inventory   stackable items: { birch_log: 26, coin: 25, … }
 *   - state.tools       unique tools: [{ id, item_id, created_at, origin, equipped }]
 *   - state.equipment   which tool is in each slot: { axe: <tool id>, … }
 *   - useEquipTool()    mutate(toolId) to equip a tool
 *   - getItem(id)       category, rarity, tool stats; itemName(id) / itemDesc(id) for text
 *   - <ItemIcon itemId=… />, <ItemLine … />, rarityColors from '@/theme'
 */
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText, Loading, YourTurn } from '@/components/misc';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import { itemName } from '@/lib/text';
import { useEquipTool, useGameState } from '@/state/game';

export default function InventoryScreen() {
  const { data: state } = useGameState();
  const equip = useEquipTool();

  if (!state?.character) return <Loading />;

  return (
    <Screen edges={[]}>
      <YourTurn task="Task 2 · Inventory" />
      <T v="label">Items</T>
      {Object.entries(state.inventory).map(([id, qty]) => (
        <T key={id} v="body">
          {itemName(id)} × {qty}
        </T>
      ))}
      <T v="label">Tools</T>
      <ErrorText error={equip.error} />
      {state.tools.map((tool) => (
        <View key={tool.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T v="body" style={{ flex: 1 }}>
            {itemName(tool.item_id)} {tool.equipped ? '(equipped)' : ''}
          </T>
          {!tool.equipped ? <Button small variant="secondary" title="Equip" onPress={() => equip.mutate(tool.id)} /> : null}
        </View>
      ))}
    </Screen>
  );
}
