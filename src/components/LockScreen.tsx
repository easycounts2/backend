import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Logo, Text } from '@/components/ui';
import { t } from '@/i18n/es';
import { useAppLock } from '@/lib/appLock';
import { useAuth } from '@/lib/auth';
import { space, useTheme } from '@/theme';

/** Cubre la app mientras está bloqueada. Pide Face ID / huella nada más aparecer. */
export function LockScreen() {
  const { locked, unlock } = useAppLock();
  const { signOut } = useAuth();
  const { colors } = useTheme();

  useEffect(() => {
    if (locked) void unlock();
  }, [locked, unlock]);

  if (!locked) return null;
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: colors.background }]}
      accessibilityViewIsModal>
      <Logo size={72} />
      <Text variant="heading" accessibilityRole="header">
        {t.lock.title}
      </Text>
      <Text tone="muted">{t.lock.body}</Text>
      <View style={styles.actions}>
        <Button label={t.lock.unlock} onPress={() => void unlock()} />
        <Button label={t.lock.signOut} variant="ghost" onPress={signOut} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.xl },
  actions: {
    alignSelf: 'stretch',
    gap: space.md,
    marginTop: space.xl,
    maxWidth: 420,
    width: '100%',
    marginHorizontal: 'auto',
  },
});
