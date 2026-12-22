import Svg, { Path } from 'react-native-svg';

import { brand, useTheme } from '@/theme';

/**
 * Símbolo de EasyCounts: dos mitades de un mismo círculo, separadas por una línea.
 * Representa "lo de cada uno" que juntos forman un todo que cuadra.
 */
export function Logo({ size = 56, top, bottom = brand.alba }: { size?: number; top?: string; bottom?: string }) {
  const { colors } = useTheme();
  // En modo oscuro, la versión invertida del logo: mitad superior casi blanca.
  const topColor = top ?? colors.symbolTop;
  return (
    <Svg width={size} height={size * 1.08} viewBox="0 0 48 52" accessibilityLabel="easycounts">
      <Path d="M4 24A20 20 0 0 1 44 24Z" fill={topColor} />
      <Path d="M4 28A20 20 0 0 0 44 28Z" fill={bottom} />
    </Svg>
  );
}
