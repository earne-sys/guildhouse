import { Text, type TextProps } from 'react-native';

import { type TextVariant, type as typeScale } from '@/theme';

/** Text in one of the theme's variants: <T v="heading">Inventory</T> */
export function T({ v = 'body', style, ...props }: TextProps & { v?: TextVariant }) {
  return <Text {...props} style={[typeScale[v], style]} />;
}
