import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

const WAYS = { right: 'M6 3.5L11.5 9 6 14.5', down: 'M3.5 6.5L9 12l5.5-5.5', up: 'M3.5 11.5L9 6l5.5 5.5' } as const;

/** La flecha de una fila: a la derecha lleva a otra pantalla; arriba y abajo, se abre aquí mismo. */
export function Chevron({ way = 'right', color }: { way?: keyof typeof WAYS; color?: string }) {
  const { colors } = useTheme();
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18" aria-hidden importantForAccessibility="no">
      <Path
        d={WAYS[way]}
        stroke={color ?? colors.textMuted}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
