import { Stack } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DemoBanner } from '@/components/DemoBanner';
import { FormHead } from '@/components/FormHead';
import { Button, Checkbox, Notice, Rule, Screen, Spinner, Text } from '@/components/ui';
import { getProvider, useBank } from '@/features/bank/hooks';
import type { BankAccount } from '@/features/bank/types';
import { t } from '@/i18n';
import { space } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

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
      goBackOr('/movimientos');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: s.title }} />
      <FormHead title={s.title} body={s.body} left={selected.length ? 0 : 1} />
      <DemoBanner />
      {!accounts ? (
        <Spinner accessibilityLabel={t.common.loading} />
      ) : (
        <View>
          {accounts.map((a) => (
            <Fragment key={a.id}>
              <Rule />
              <View style={styles.row}>
                <Checkbox
                  label={`${a.name} ·· ${a.last4}`}
                  checked={selected.includes(a.id)}
                  onChange={(on) => setPicked(on ? [...selected, a.id] : selected.filter((x) => x !== a.id))}
                />
              </View>
            </Fragment>
          ))}
          <Rule />
        </View>
      )}
      <Text variant="caption" tone="muted">
        {s.noPasswords}
      </Text>
      <Notice tone="info" message={selected.length === 0 ? s.pickOne : null} />
      <Button label={s.grant} disabled={selected.length === 0} loading={busy} onPress={grant} />
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { paddingVertical: space.sm } });
