import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';

import { Button, Card, Text } from './ui';

/** Aviso para invitados sin cuenta: qué pueden hacer y cómo crear la cuenta sin perder nada. */
export function GuestBanner() {
  const { isGuest } = useAuth();
  if (!isGuest) return null;
  return (
    <Card style={styles.card}>
      <Text variant="caption">{t.guest.banner}</Text>
      <Button label={t.guest.create} variant="secondary" onPress={() => router.push('/perfil/crear-cuenta')} />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: space.sm } });
