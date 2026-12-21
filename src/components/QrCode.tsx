import { create } from 'qrcode/lib/core/qrcode';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { brand } from '@/theme';

/** Convierte la matriz del QR en un único trazado SVG (un cuadrado por módulo oscuro). */
export function qrPath(value: string): { size: number; d: string } {
  const { modules } = create(value, { errorCorrectionLevel: 'M' });
  let d = '';
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (modules.get(row, col)) d += `M${col} ${row}h1v1h-1z`;
    }
  }
  return { size: modules.size, d };
}

/**
 * Código QR. Siempre oscuro sobre claro (Tinta sobre Tiza) y con margen,
 * también en modo oscuro: las cámaras leen peor un QR invertido.
 */
export function QrCode({ value, size = 220, label }: { value: string; size?: number; label: string }) {
  const { size: n, d } = useMemo(() => qrPath(value), [value]);
  const quiet = 4;
  const box = n + quiet * 2;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`${-quiet} ${-quiet} ${box} ${box}`}>
        <Rect x={-quiet} y={-quiet} width={box} height={box} fill={brand.tiza} />
        <Path d={d} fill={brand.tinta} />
      </Svg>
    </View>
  );
}
