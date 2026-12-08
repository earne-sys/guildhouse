import type { NativeStackNavigationOptions } from 'expo-router';

import { colors, fonts } from '@/theme';

/** Header look for the stacks inside the Character and Adventure tabs. */
export const stackScreenOptions: NativeStackNavigationOptions = {
  headerStyle: { backgroundColor: colors.background },
  headerTintColor: colors.goldBright,
  headerTitleStyle: { fontFamily: fonts.headingSemi, fontSize: 22 },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.background },
};
