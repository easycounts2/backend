import { StyleSheet, View } from 'react-native';

import { fonts, space, useTheme } from '@/theme';

import { Logo } from './Logo';
import { Text } from './Text';

/**
 * Símbolo + nombre. El nombre va siempre en minúsculas y en negrita: "easycounts".
 * Nota de marca: el prompt de identidad habla del punto de la "i" en melocotón, pero el nombre
 * no tiene "i"; el melocotón vive en la mitad inferior del símbolo.
 */
export function Wordmark({ size = 28, showName = true }: { size?: number; showName?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel="easycounts">
      <Logo size={size} />
      {showName ? (
        <Text
          style={{
            fontFamily: fonts.bold,
            fontSize: Math.round(size * 0.82),
            lineHeight: Math.round(size * 1.05),
            letterSpacing: -0.6,
            color: colors.text,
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
