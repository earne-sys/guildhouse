import { Redirect, Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { ColorValue } from 'react-native';

import { Icon } from '@/components/icons';
import { Loading } from '@/components/misc';
import { useGameState } from '@/state/game';
import { useSession } from '@/state/session';
import { colors } from '@/theme';

/** The five tabs from GDD ch. 28. Guild, Tavern and World open in later versions. */
export default function TabsLayout() {
  const { t } = useTranslation();
  const { session, ready } = useSession();
  const state = useGameState();

  if (!ready) return <Loading />;
  if (!session) return <Redirect href="/welcome" />;
  if (state.data && !state.data.character) return <Redirect href="/create-character" />;
  if (state.data?.character && state.data.character.primary_path === null) return <Redirect href="/choose-path" />;

  const icon = (name: string, locked = false) =>
    function TabIcon({ color, size }: { color: ColorValue; size: number }) {
      return <Icon name={name} size={size} color={locked ? colors.locked : String(color)} />;
    };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.goldBright,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.backgroundDeep, borderTopColor: colors.border },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="guild" options={{ title: t('tabs.guild'), tabBarIcon: icon('castle', true) }} />
      <Tabs.Screen name="character" options={{ title: t('tabs.character'), tabBarIcon: icon('account-outline') }} />
      <Tabs.Screen name="adventure" options={{ title: t('tabs.adventure'), tabBarIcon: icon('compass-outline') }} />
      <Tabs.Screen name="tavern" options={{ title: t('tabs.tavern'), tabBarIcon: icon('glass-mug-variant', true) }} />
      <Tabs.Screen name="world" options={{ title: t('tabs.world'), tabBarIcon: icon('map-outline', true) }} />
    </Tabs>
  );
}
