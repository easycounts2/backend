import { StyleSheet, View } from 'react-native';

import { Button, Logo, Screen, Text } from '@/components/ui';
import { t } from '@/i18n/es';
import { useAuth } from '@/lib/auth';
import { isBackendConfigured } from '@/lib/env';
import { space } from '@/theme';

/**
 * Bienvenida. En la fase 1 los botones llevan a registro y acceso reales
 * (email, Apple, Google). Mientras Supabase no esté configurado, entran en modo local.
 */
export default function Welcome() {
  const { enterLocalPreview } = useAuth();

  return (
    <Screen>
      <View style={styles.hero}>
        <Logo size={72} />
        <Text variant="label" tone="muted">
          {t.brand.name}
        </Text>
        <Text variant="title" style={styles.center}>
          {t.welcome.title}
        </Text>
        <Text tone="muted" style={styles.center}>
          {t.welcome.body}
        </Text>
      </View>

      <View style={styles.actions}>
        <Button label={t.welcome.create} onPress={enterLocalPreview} disabled={isBackendConfigured} />
        <Button
          label={t.welcome.login}
          variant="secondary"
          onPress={enterLocalPreview}
          disabled={isBackendConfigured}
        />
        <Text variant="caption" tone="muted" style={styles.center}>
          {t.welcome.legal}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingTop: space.xxxl },
  actions: { gap: space.md, paddingBottom: space.lg },
  center: { textAlign: 'center' },
});
