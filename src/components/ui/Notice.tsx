import { StyleSheet, View } from 'react-native';

import { radius, space, useTheme } from '@/theme';

import { Text } from './Text';

/** Aviso dentro de un formulario: error o confirmación. Se anuncia al lector de pantalla. */
export function Notice({ message, tone = 'danger' }: { message?: string | null; tone?: 'danger' | 'info' }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[styles.box, { backgroundColor: tone === 'danger' ? colors.dangerSoft : colors.primarySoft }]}>
      <Text tone={tone === 'danger' ? 'danger' : 'primary'}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ box: { borderRadius: radius.md, padding: space.md } });
