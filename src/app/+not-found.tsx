import { router, Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Mark } from '@/components/brand';
import { Button, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { space } from '@/theme';

/** Ruta que no existe: el símbolo abierto, una frase y vuelta a los grupos. */
export default function NotFound() {
  const n = t.notFound;
  return (
    <Screen>
      <Stack.Screen options={{ title: n.title }} />
      <View style={styles.circle}>
        <Mark size={120} apart={0.6} />
      </View>
      <Text variant="display" accessibilityRole="header">
        {n.title}
      </Text>
      <Text tone="muted">{n.body}</Text>
      <Button label={n.back} onPress={() => router.replace('/')} />
    </Screen>
  );
}

const styles = StyleSheet.create({ circle: { alignItems: 'center', paddingTop: space.xxxl, paddingBottom: space.xl } });
