import { StyleSheet, View } from 'react-native';

import { fonts, space, useTheme } from '@/theme';

import { Logo } from './Logo';
import { Text } from './Text';

/**
 * Símbolo + nombre. El nombre va siempre en minúsculas y en Onest SemiBold al −4 % (kit de marca): "easycounts".
 * Nota de marca: el prompt de identidad habla del punto de la "i" en melocotón, pero el nombre
 * no tiene "i"; el melocotón vive en la mitad inferior del símbolo.
 */
export function Wordmark({
  size = 28,
  showName = true,
  color,
  top,
  bottom,
}: {
  size?: number;
  showName?: boolean;
  /** Color del nombre y de las mitades cuando va sobre un campo de color. */
  color?: string;
  top?: string;
  bottom?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel="easycounts">
      <Logo size={size} top={top} bottom={bottom} />
      {showName ? (
        <Text
          style={{
            fontFamily: fonts.semibold,
            fontSize: Math.round(size * 0.82),
            lineHeight: Math.round(size * 1.05),
            letterSpacing: size * 0.82 * -0.04,
            color: color ?? colors.text,
          }}>
          easycounts
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
