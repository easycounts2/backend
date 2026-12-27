import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { FormHead } from '@/components/FormHead';
import { Button, Notice, Screen, ScreenSkeleton, Text } from '@/components/ui';
import { AccountPicker } from '@/features/bank/AccountPicker';
import { useBank } from '@/features/bank/hooks';
import { type BankErrorCode, bankErrorCode, currentGrant, finishConnection } from '@/features/bank/live';
import type { BankGrant } from '@/features/bank/types';
import { t } from '@/i18n';

/** Banco de verdad, paso 2: de vuelta de su web. Se canjea el permiso y se eligen las cuentas una a una. */
export default function BackFromBank() {
  const { estado, codigo, fallo, retomar } = useLocalSearchParams<{
    estado?: string;
    codigo?: string;
    fallo?: string;
    /** El permiso ya está dado: solo falta elegir cuentas. */
    retomar?: string;
  }>();
  const bank = useBank();
  const [grant, setGrant] = useState<BankGrant | null>(null);
  const [failed, setFailed] = useState<BankErrorCode | null>(null);
  const l = t.movements.live;
  const s = t.movements.consent;
  const usable = Boolean(retomar || (estado && codigo)) && !fallo;
  const error = usable ? failed : bankErrorCode(fallo ?? 'caducado');

  useEffect(() => {
    if (!usable) return;
    let alive = true;
    (retomar ? currentGrant() : finishConnection(estado!, codigo!)).then(
      (g) => alive && (g ? setGrant(g) : setFailed('caducado')),
      (e) => alive && setFailed(bankErrorCode(e)),
    );
    return () => {
      alive = false;
    };
  }, [usable, retomar, estado, codigo]);

  return (
    <Screen title={s.title}>
      <Stack.Screen options={{ title: s.title }} />
      {error ? (
        <>
          <FormHead title={l.title} left={1} />
          <Notice message={l.errors[error]} />
          <Button label={l.retry} onPress={() => router.replace('/movimientos/banco')} />
        </>
      ) : grant ? (
        <AccountPicker bank={bank} grant={grant} />
      ) : (
        <>
          <Text accessibilityLiveRegion="polite">{l.returning}</Text>
          <ScreenSkeleton />
        </>
      )}
    </Screen>
  );
}
