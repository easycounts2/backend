import { create } from 'qrcode/lib/core/qrcode';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { brand } from '@/theme';

/** Lado del hueco central frente al del código: un 5 % del área, muy por debajo del 30 % que recupera H. */
const MARK = 0.22;

/** Convierte la matriz del QR en un único trazado SVG (un cuadrado por módulo oscuro). */
export function qrPath(value: string): { size: number; d: string } {
  const { modules } = create(value, { errorCorrectionLevel: 'H' });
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
  const r = n * MARK * 0.38;
  const g = r * 0.1;
  const box = n + quiet * 2;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`${-quiet} ${-quiet} ${box} ${box}`}>
        <Rect x={-quiet} y={-quiet} width={box} height={box} fill={brand.tiza} />
        <Path d={d} fill={brand.tinta} />
        {/* El círculo partido en el centro: quien lo escanea ya sabe de quién es. */}
        <Circle cx={n / 2} cy={n / 2} r={(n * MARK) / 2} fill={brand.tiza} />
        <Path
          d={`M${-r} ${-g}a${r} ${r} 0 0 1 ${r * 2} 0z`}
          transform={`translate(${n / 2} ${n / 2})`}
          fill={brand.pino}
        />
        <Path
          d={`M${-r} ${g}a${r} ${r} 0 0 0 ${r * 2} 0z`}
          transform={`translate(${n / 2} ${n / 2})`}
          fill={brand.alba}
        />
      </Svg>
    </View>
  );
}
