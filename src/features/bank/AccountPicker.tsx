import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Checkbox, Notice, Rule, Text } from '@/components/ui';
import { t } from '@/i18n';
import { space } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

import type { useBank } from './hooks';
import type { BankGrant } from './types';

/** Cuentas elegidas una a una. La misma pieza para el banco de demostración y para el de verdad. */
export function AccountPicker({ bank, grant }: { bank: ReturnType<typeof useBank>; grant: BankGrant }) {
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const s = t.movements.consent;
  // Al renovar, se parte de las cuentas que ya estaban elegidas, si siguen ahí.
  const selected = (picked ?? bank.connection?.selectedAccountIds ?? []).filter((id) =>
    grant.accounts.some((a) => a.id === id),
  );

  async function confirm() {
    setBusy(true);
    try {
      await bank.connect(grant, selected);
      goBackOr('/movimientos');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <View>
        {grant.accounts.map((a) => (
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
      <Text variant="caption" tone="muted">
        {grant.mode === 'demo' ? s.noPasswords : t.movements.live.noPasswords}
      </Text>
      <Notice tone="info" message={selected.length === 0 ? s.pickOne : null} />
      <Button label={s.grant} disabled={selected.length === 0} loading={busy} onPress={confirm} />
    </>
  );
}

const styles = StyleSheet.create({ row: { paddingVertical: space.sm } });
