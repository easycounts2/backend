import Svg, { Path, Rect } from 'react-native-svg';

import { barsBox, ringPath } from '@/components/brand/geometry';
import { markShape, useTheme } from '@/theme';

const D = 42;
const bars = barsBox(D, markShape.logo);
const RING = ringPath(D, markShape.logo);

/**
 * Símbolo de easycounts: una «C» abierta, las cuentas, con dos barras iguales dentro, «=».
 * En oscuro, la versión invertida: anillo casi blanco y barras claras.
 */
export function Logo({ size = 56, ring, bar }: { size?: number; ring?: string; bar?: string }) {
  const { colors } = useTheme();
  const fill = bar ?? colors.bar;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${D} ${D}`} accessibilityLabel="easycounts">
      <Path d={RING} fill={ring ?? colors.ring} />
      <Rect x={bars.x} y={bars.top} width={bars.width} height={bars.h} rx={bars.h / 2} fill={fill} />
      <Rect x={bars.x} y={bars.bottom} width={bars.width} height={bars.h} rx={bars.h / 2} fill={fill} />
    </Svg>
  );
}
