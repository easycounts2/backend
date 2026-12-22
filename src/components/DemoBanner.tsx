import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { radius, space, useTheme } from '@/theme';

import { Text } from './ui';

/** Aviso fijo del modo demo: los datos de ejemplo nunca se confunden con datos reales. */
export function DemoBanner() {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="alert" style={[styles.box, { backgroundColor: colors.surfaceMuted }]}>
      <Text variant="caption">{t.movements.demoBanner}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.field, padding: space.md },
});
