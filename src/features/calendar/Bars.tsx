import { View } from 'react-native';

import { barLengths } from '@/components/brand/geometry';
import { useTheme } from '@/theme';

/**
 * Las dos barras del logo en pequeño: arriba, tu parte; abajo, la de los demás, con su proporción exacta. En azul lo
 * que ya cuenta y en cielo lo que está por llegar. Con los importes ocultos se igualan, para no delatar nada.
 */
export function Bars({
  part,
  coming,
  hidden,
  width,
  height = 4,
  scale = 1,
  color,
}: {
  part: number;
  coming: boolean;
  hidden: boolean;
  width: number;
  height?: number;
  /** Parte del ancho que ocupa la barra mayor: para comparar meses entre sí. */
  scale?: number;
  /** Color único, sobre un día elegido. */
  color?: string;
}) {
  const { colors } = useTheme();
  const { top, bottom } = hidden ? { top: 1, bottom: 1 } : barLengths(part);
  const ink = { backgroundColor: color ?? (coming ? colors.barSoft : colors.bar), opacity: color && coming ? 0.6 : 1 };
  const long = (n: number) => (n > 0 ? Math.max(height, n * (hidden ? 1 : scale) * width) : 0);
  return (
    <View style={{ width, gap: Math.max(2, height / 2) }}>
      {[top, bottom].map((n, i) => (
        <View key={i} style={[{ height, width: long(n), borderRadius: height / 2 }, ink]} />
      ))}
    </View>
  );
}
