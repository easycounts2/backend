import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CircleFace, LivingCircle, useCircleSize } from '@/components/brand';
import { Button, ListRow, Notice, Screen, Text } from '@/components/ui';
import { revokeBeforeLeaving } from '@/features/bank/live';
import { eraseMyReceipts, myReceipts } from '@/features/expenses/api';
import { t } from '@/i18n';
import { analytics } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { goBackOr } from '@/lib/upFrom';
import { useFocusLoad } from '@/lib/useFocusLoad';

/**
 * Borrar la cuenta desde la app (obligatorio en App Store y Google Play). Tres toques desde la app:
 * Perfil → «Borrar mi cuenta» → «Borrar mi cuenta para siempre». Esta pantalla es la confirmación:
 * explica qué se borra y qué se queda, sin pedir que se escriba nada.
 */
export default function DeleteAccount() {
  const { session } = useAuth();
  const { deleteAccount } = useProfile();
  const size = Math.min(useCircleSize(460), 320);
  const d = t.deleteAccount;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Cuántos recibos subí. Mientras no se sabe, no se ofrece borrarlos. */
  const [receipts, setReceipts] = useState(0);
  const [erase, setErase] = useState(false);
  useFocusLoad(
    useCallback(async () => {
      setReceipts(
        await myReceipts().then(
          (l) => l.length,
          () => 0,
        ),
      );
    }, []),
  );

  async function submit() {
    setBusy(true);
    setError(null);
    // Antes que nada: después ya no hay cuenta con la que borrarlos. Si falla, no se borra nada más.
    if (erase && receipts) {
      try {
        await eraseMyReceipts();
      } catch {
        setError(d.receiptsFailed);
        setBusy(false);
        return;
      }
    }
    try {
      // El aviso de baja sale antes de borrar (sin datos personales); después se borra todo lo local de métricas.
      await analytics.track('account_deleted', { reason: 'none' }).catch(() => null);
      await analytics.flush().catch(() => 0);
      // El permiso del banco se retira antes, mientras hay sesión. Si falla, la baja sigue: sin la cuenta nadie puede usarlo.
      if (session) await revokeBeforeLeaving(session.user.id);
      await deleteAccount();
      await analytics.setConsent(false).catch(() => undefined);
    } catch {
      setError(t.auth.errors.unknown);
      setBusy(false);
    }
  }

  return (
    <Screen title={d.title}>
      <Text variant="display" accessibilityRole="header">
        {d.title}
      </Text>
      {/* Lo que se va y lo que se queda, separados del todo: es lo único que hay que entender aquí. */}
      <View style={styles.circle}>
        <LivingCircle
          size={size}
          open={1}
          top={{
            label: `${d.goes}: ${d.goesWhat}`,
            children: <CircleFace size={size} height={size / 2} side="top" label={d.goes} word={d.goesWhat} />,
          }}
          bottom={{
            label: `${d.stays}: ${d.staysWhat}`,
            children: (
              <CircleFace
                size={size}
                height={size / 2}
                side="bottom"
                label={d.stays}
                word={d.staysWhat}
                line={d.staysHow}
              />
            ),
          }}
        />
      </View>
      <Text>{d.body}</Text>
      {receipts ? (
        <ListRow
          label={d.receipts}
          hint={d.receiptsHint(receipts)}
          value={erase}
          onValueChange={setErase}
          disabled={busy}
        />
      ) : null}
      <Notice message={error} />
      <Button label={t.deleteAccount.submit} variant="danger" loading={busy} onPress={submit} />
      <Button label={t.deleteAccount.cancel} variant="ghost" onPress={() => goBackOr('/perfil')} />
    </Screen>
  );
}

const styles = StyleSheet.create({ circle: { alignItems: 'center' } });
