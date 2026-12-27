import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Button, Card, Notice, Text } from '@/components/ui';
import { t } from '@/i18n';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { space } from '@/theme';

import { currentGrant, revokeLive } from './live';
import type { BankGrant } from './types';

/** Hay un permiso en vigor y este móvil no lo está usando: se retoma o se retira, pero no se queda sin que se vea. */
export function ResumeBank({ onDone }: { onDone: (message: string) => void }) {
  const r = t.movements.live.resume;
  const [grant, setGrant] = useState<BankGrant | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useFocusLoad(
    useCallback(
      () =>
        currentGrant()
          .then(setGrant)
          .catch(() => undefined),
      [],
    ),
  );
  if (!grant) return null;

  async function withdraw() {
    setBusy(true);
    setFailed(false);
    try {
      const confirmed = await revokeLive(grant!.permit);
      setGrant(null);
      onDone(confirmed ? t.movements.status.disconnected : t.movements.status.disconnectedUnsure);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.gap}>
      <Text variant="bodyStrong">{r.title(grant.institutionName)}</Text>
      <Text tone="muted">{r.body}</Text>
      <Button label={r.pick} variant="secondary" onPress={() => router.push('/movimientos/vuelta?retomar=1')} />
      <Button label={r.withdraw} variant="ghost" loading={busy} onPress={() => void withdraw()} />
      <Notice message={failed ? t.movements.status.disconnectFailed : null} />
    </Card>
  );
}

const styles = StyleSheet.create({ gap: { gap: space.md } });
