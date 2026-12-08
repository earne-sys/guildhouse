import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { stackScreenOptions } from '@/components/stackOptions';

export default function AdventureLayout() {
  const { t } = useTranslation();
  return (
    <Stack screenOptions={stackScreenOptions}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[actionId]" options={{ title: '' }} />
      <Stack.Screen name="contracts" options={{ title: t('contractsScreen.title') }} />
    </Stack>
  );
}
