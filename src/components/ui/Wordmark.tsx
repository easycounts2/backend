import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

import { Logo } from './Logo';
import { WORDMARK } from './wordmarkPath';

/** Caja del nombre en el logo horizontal: 155 de ancho por 42 de alto, como el símbolo. */
const [X, Y, W, H] = [57, 9, 155, 42];
/** Aire entre símbolo y nombre: el del logo horizontal. */
const GAP = 12 / 42;

/**
 * Logo horizontal: símbolo y nombre, siempre en minúsculas. El nombre va trazado, no escrito, para
 * que sea idéntico al del kit aunque la letra aún no se haya cargado.
 */
export function Wordmark({
  size = 28,
  color,
  ring,
  bar,
}: {
  /** Alto del símbolo. */
  size?: number;
  /** Colores propios cuando va sobre un fondo de color. */
  color?: string;
  ring?: string;
  bar?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { gap: size * GAP }]} accessibilityRole="header" accessibilityLabel="easycounts">
      <Logo size={size} ring={ring} bar={bar} />
      <Svg width={(size * W) / H} height={size} viewBox={`${X} ${Y} ${W} ${H}`}>
        <Path d={WORDMARK} fill={color ?? colors.text} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });
