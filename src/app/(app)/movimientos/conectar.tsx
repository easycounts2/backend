import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { DemoBanner } from '@/components/DemoBanner';
import { Button, Card, Checkbox, Notice, Screen, Text } from '@/components/ui';
import { getProvider, useBank } from '@/features/bank/hooks';
import type { BankAccount } from '@/features/bank/types';
import { t } from '@/i18n/es';

/** Consentimiento: cuentas elegidas una a una, solo lectura, sin pedir claves bancarias. */
export default function ConnectBank() {
  const bank = useBank();
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const s = t.movements.consent;

  useEffect(() => {
    let alive = true;
    void getProvider()
      .listAccounts()
      .then((a) => {
        if (alive) setAccounts(a);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Al renovar, se parte de las cuentas que ya estaban elegidas.
  const selected = picked ?? bank.connection?.selectedAccountIds ?? [];

  async function grant() {
    setBusy(true);
    try {
      await bank.connect(selected);
      router.back();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: s.title }} />
      <DemoBanner />
      <Text variant="title" accessibilityRole="header">
        {s.title}
      </Text>
      <Text>{s.body}</Text>
      {!accounts ? (
        <ActivityIndicator accessibilityLabel={t.common.loading} />
      ) : (
        <Card>
          {accounts.map((a) => (
            <Checkbox
              key={a.id}
              label={`${a.name} ·· ${a.last4}`}
              checked={selected.includes(a.id)}
              onChange={(on) => setPicked(on ? [...selected, a.id] : selected.filter((x) => x !== a.id))}
            />
          ))}
        </Card>
      )}
      <Text variant="caption" tone="muted">
        {s.noPasswords}
      </Text>
      <Notice tone="info" message={selected.length === 0 ? s.pickOne : null} />
      <Button label={s.grant} disabled={selected.length === 0} loading={busy} onPress={grant} />
    </Screen>
  );
}
