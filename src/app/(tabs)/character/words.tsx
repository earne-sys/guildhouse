/**
 * EARNED WORDS: Burak's screen (docs/your-turn.md, Task 1).
 *
 * This stub works, but it's plain on purpose. Everything you need is ready:
 *   - state.words                 the lines this character has earned: [{ id, earned_at }]
 *   - state.character.chosen_words the line they currently show (or null)
 *   - useChooseWords()            mutate(id) to show a line, mutate(null) to stop
 *   - wordsText(id), getWords(id) the text, tone and rarity of a line
 */
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/Button';
import { Loading, YourTurn } from '@/components/misc';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import { wordsText } from '@/lib/text';
import { useChooseWords, useGameState } from '@/state/game';

export default function WordsScreen() {
  const { t } = useTranslation();
  const { data: state } = useGameState();
  const choose = useChooseWords();

  if (!state?.character) return <Loading />;

  return (
    <Screen edges={[]}>
      <YourTurn task="Task 1 · Earned Words" />
      {state.words.length === 0 ? <T v="muted">{t('character.noWordsYet')}</T> : null}
      {state.words.map((w) => (
        <T key={w.id} v="body">
          “{wordsText(w.id)}”
          {state.character?.chosen_words === w.id ? '  ✓' : ''}
        </T>
      ))}
      {state.words[0] ? (
        <Button
          small
          variant="secondary"
          title="Speak the first line (stub)"
          onPress={() => choose.mutate(state.words[0]!.id)}
          loading={choose.isPending}
        />
      ) : null}
    </Screen>
  );
}
