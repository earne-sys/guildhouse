import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ErrorText, Loading, Pill, Quote } from '@/components/misc';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { T } from '@/components/T';
import { CONTENT, getWords } from '@/content';
import { formatDate } from '@/lib/format';
import { rarityName, toneName, wordsText } from '@/lib/text';
import { useChooseWords, useGameState } from '@/state/game';
import { rarityColors, space } from '@/theme';

export default function WordsScreen() {
  const { t } = useTranslation();
  const { data: state } = useGameState();
  const choose = useChooseWords();
  if(!state?.character) return <Loading />;

  const earned = [...state.words].reverse();
  const chosen = state.character.chosen_words;


  return (
    <Screen edges={[]}>
      <T v="subheading">
        {t('wordsScreen.count', {earned: state.words.length, total: CONTENT.words.length })}
      </T>
      <T v="muted">{t('wordsScreen.intro')}</T>
      <ErrorText error={choose.error} />

        {earned.length === 0 ? (
          <Panel>
            <T v="body">{t('wordsScreen.empty')}</T>
          </Panel>
        ) : null}
      


      {earned.map((entry) => {
        const line = getWords(entry.id);
        if (!line) return null;
        const isChosen = entry.id === chosen;
        return(
          <Pressable
          key={entry.id}
          onPress={() => choose.mutate(isChosen ? null : entry.id)}
          accessibilityRole="button"
          accessibilityState={{ selected: isChosen}}
          >

          <Panel highlight={isChosen}>
            <Quote>{wordsText(entry.id)}</Quote>
            <View style={styles.row}>
              <Pill text={toneName(line.tone)} />
              <T v="caption" style={{ color:
              rarityColors[line.rarity] }}>
                {rarityName(line.rarity)}
              </T>
            </View>
            <T v="caption">{t('wordsScreen.earnedOn', { date:
            formatDate(entry.earned_at) })}</T>
            {isChosen ? <T v="label">{t('wordsScreen.shown')}</T> : null}
          </Panel>
          </Pressable>
        );
        
})}
    </Screen>
  );
}

 const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap:
    space(2) },
  });


  

 