import { Stack } from 'expo-router';
import { useState } from 'react';

import { DemoBanner } from '@/components/DemoBanner';
import { FormHead } from '@/components/FormHead';
import { Screen } from '@/components/ui';
import { AccountPicker } from '@/features/bank/AccountPicker';
import { demoGrant } from '@/features/bank/demoProvider';
import { useBank } from '@/features/bank/hooks';
import { t } from '@/i18n';

/** Probar con datos de ejemplo: cuentas elegidas una a una, sin banco ni servidor. */
export default function ConnectDemo() {
  const bank = useBank();
  const [grant] = useState(() => demoGrant());
  const s = t.movements.consent;
  return (
    <Screen title={s.title}>
      <Stack.Screen options={{ title: s.title }} />
      <FormHead title={s.title} body={s.body} left={bank.connection ? 0 : 1} />
      <DemoBanner />
      <AccountPicker bank={bank} grant={grant} />
    </Screen>
  );
}
