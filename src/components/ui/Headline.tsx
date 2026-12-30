import { type ComponentProps } from 'react';
import { Text as RNText } from 'react-native';

import { fonts } from '@/theme';

import { Text } from './Text';

/**
 * Titular de la entrada: la palabra entre asteriscos va en serif cursiva. Solo antes de tener cuenta o grupo y en
 * piezas de fuera de la app; nunca en cifras, listas ni pantallas de uso diario.
 */
export function Headline({ children, ...rest }: Omit<ComponentProps<typeof Text>, 'children'> & { children: string }) {
  return (
    <Text variant="display" accessibilityRole="header" {...rest}>
      {children.split('*').map((part, i) =>
        i % 2 ? (
          <RNText key={i} style={{ fontFamily: fonts.serif, letterSpacing: -0.8 }}>
            {part}
          </RNText>
        ) : (
          part
        ),
      )}
    </Text>
  );
}
