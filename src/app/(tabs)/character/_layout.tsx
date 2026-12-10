import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { stackScreenOptions } from '@/components/stackOptions';

export default function CharacterLayout() {
  const { t } = useTranslation();
  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="inventory" options={{ title: t('inventory.title') }} />
      <Stack.Screen name="words" options={{ title: t('wordsScreen.title') }} />
      <Stack.Screen name="chronicle" options={{ title: t('chronicleScreen.title') }} />
      <Stack.Screen name="titles" options={{ title: t('titlesScreen.title') }} />
    </Stack>
  );
}
