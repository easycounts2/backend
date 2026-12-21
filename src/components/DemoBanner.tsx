import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n/es';
import { radius, space, useTheme } from '@/theme';

import { Text } from './ui';

/** Aviso fijo del modo demo: los datos de ejemplo nunca se confunden con datos reales. */
export function DemoBanner() {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={[styles.box, { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}>
      <Text variant="caption">{t.movements.demoBanner}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.md, padding: space.md },
});
