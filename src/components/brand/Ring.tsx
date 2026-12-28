import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { MarkShape } from '@/theme';

import { ringPath } from './geometry';

/** El anillo abierto del símbolo. Es el total: lo que las dos barras tienen dentro. */
export function Ring({ d, shape, color }: { d: number; shape: MarkShape; color: string }) {
  return (
    <Svg width={d} height={d} viewBox={`0 0 ${d} ${d}`} style={styles.ring}>
      <Path d={ringPath(d, shape)} fill={color} />
    </Svg>
  );
}

const styles = StyleSheet.create({ ring: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' } });
