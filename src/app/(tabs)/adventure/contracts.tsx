/**
 * VILLAGE CONTRACTS: Burak's screen (docs/your-turn.md, Task 3).
 *
 * This stub works, but it's plain on purpose. Everything you need is ready:
 *   - state.contracts        open requests: [{ id, template_id, posted_at, set_aside_at }]
 *   - getContract(template)  { giver, itemId, qty, rewardCoins, … }
 *   - contractTitle/contractText/giverName(…) for the words
 *   - useFulfilContract()    mutate(id); on success show router.push('/result')
 *   - useSetAsideContract()  mutate(id); allowed once set_aside_at has passed
 *   - useServerNow()         server time, for the set-aside countdown
 */
import { router } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { ErrorText, Loading, YourTurn } from '@/components/misc';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import { getContract } from '@/content';
import { contractTitle, itemName } from '@/lib/text';
import { useFulfilContract, useGameState } from '@/state/game';

export default function ContractsScreen() {
  const { data: state } = useGameState();
  const fulfil = useFulfilContract();

  if (!state?.character) return <Loading />;

  return (
    <Screen edges={[]}>
      <YourTurn task="Task 3 · Village Contracts" />
      <ErrorText error={fulfil.error} />
      {state.contracts.map((c) => {
        const def = getContract(c.template_id);
        if (!def) return null;
        return (
          <View key={c.id} style={{ gap: 4 }}>
            <T v="subheading">{contractTitle(c.template_id)}</T>
            <T v="caption">
              {def.qty} × {itemName(def.itemId)} → {def.rewardCoins} coins (you have {state.inventory[def.itemId] ?? 0})
            </T>
            <Button
              small
              variant="secondary"
              title="Deliver"
              onPress={() => fulfil.mutate(c.id, { onSuccess: () => router.push('/result') })}
            />
          </View>
        );
      })}
    </Screen>
  );
}
