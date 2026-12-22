import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Button, Card, Notice, Text } from '@/components/ui';
import { t } from '@/i18n';
import { isGuestSession } from '@/lib/guest';
import { supabase } from '@/lib/supabase';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { space } from '@/theme';

/** Lista de espera del banco conectado: apuntarse o salir con un toque. */
export function BankWaitlist() {
  const w = t.movements.waitlist;
  const [joined, setJoined] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase || (await isGuestSession())) return setJoined(null);
    const { data } = await supabase.from('bank_waitlist').select('user_id').maybeSingle();
    setJoined(Boolean(data));
  }, []);
  useFocusLoad(load);

  if (!supabase || joined === null) return null;

  async function toggle() {
    if (!supabase || busy) return;
    setBusy(true);
    setError(null);
    const { error: e } = joined
      ? await supabase.rpc('salir_lista_banco')
      : await supabase.rpc('apuntarme_lista_banco', {});
    setBusy(false);
    if (e) return setError(t.auth.errors.unknown);
    setJoined(!joined);
  }

  return (
    <Card style={styles.gap}>
      <Text variant="bodyStrong">{joined ? w.joinedTitle : w.title}</Text>
      <Text tone="muted">{joined ? w.joinedBody : w.body}</Text>
      <Button
        label={joined ? w.leave : w.join}
        variant={joined ? 'ghost' : 'primary'}
        loading={busy}
        onPress={() => void toggle()}
      />
      <Notice message={error} />
    </Card>
  );
}

const styles = StyleSheet.create({ gap: { gap: space.sm } });
