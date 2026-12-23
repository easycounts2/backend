import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { t } from '@/i18n';
import { radius, space, useTheme } from '@/theme';

/**
 * Antes de invitar al otro progenitor: ¿es seguro hacerlo? La respuesta no se guarda ni se envía;
 * «Sí o no lo sé» solo abre la pantalla de seguridad.
 */
export function SafetyAsk() {
  const { colors } = useTheme();
  const [gone, setGone] = useState(false);
  const s = t.safety.ask;
  if (gone) return null;
  return (
    <View style={[styles.box, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Text variant="bodyStrong" accessibilityRole="header">
        {s.title}
      </Text>
      <Text variant="caption" tone="muted">
        {s.body}
      </Text>
      <View style={styles.row}>
        <Button label={s.no} variant="secondary" style={styles.flex} onPress={() => setGone(true)} />
        <Button label={s.yes} variant="secondary" style={styles.flex} onPress={() => router.push('/seguridad')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm, paddingTop: space.xs },
  flex: { flex: 1 },
});
