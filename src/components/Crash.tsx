import type { ErrorBoundaryProps } from 'expo-router';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { space, useTheme } from '@/theme';

import { Button } from './ui/Button';
import { Logo } from './ui/Logo';
import { Text } from './ui/Text';

/**
 * Lo que se ve si una pantalla falla al pintarse. Sin navegación ni animaciones ni datos: solo puede
 * depender de lo mínimo, porque lo demás puede ser lo que ha fallado.
 */
export function Crash({ retry }: ErrorBoundaryProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const c = t.common.crash;
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.root, { paddingTop: insets.top + space.xxl }]}>
      <View style={styles.logo}>
        <Logo size={72} />
      </View>
      <Text variant="display" accessibilityRole="header">
        {c.title}
      </Text>
      <Text tone="muted">{c.body}</Text>
      <Button label={t.common.retry} onPress={() => void retry()} />
      {Platform.OS === 'web' ? (
        <Button label={c.restart} variant="ghost" onPress={() => globalThis.location.assign('/')} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, gap: space.lg, padding: space.xl, width: '100%', maxWidth: 560, alignSelf: 'center' },
  logo: { alignItems: 'center', paddingVertical: space.xl },
});
