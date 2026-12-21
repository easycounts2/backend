import { router } from 'expo-router';
import { useState } from 'react';

import { Button, ChipGroup, ListRow, Notice, Screen, Text, TextField } from '@/components/ui';
import { createGroup, groupErrorMessage } from '@/features/groups/api';
import { CURRENCIES, kindOptions } from '@/features/groups/kinds';
import type { GroupKind } from '@/features/groups/types';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { TEMPLATE_OF } from '@/lib/analytics/mapping';
import { useProfile } from '@/lib/profile';

export default function NewGroup() {
  const { profile } = useProfile();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<GroupKind>('piso');
  const [currency, setCurrency] = useState<string>(profile?.default_currency ?? 'EUR');
  const [approval, setApproval] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requiresApproval = approval ?? kind === 'coparentalidad';
  const currencies = CURRENCIES.includes(currency as (typeof CURRENCIES)[number])
    ? CURRENCIES
    : [currency, ...CURRENCIES];

  async function submit() {
    if (!name.trim()) return setError(t.groups.new.nameRequired);
    setBusy(true);
    setError(null);
    try {
      const id = await createGroup({ name: name.trim(), kind, currency, requiresApproval });
      analytics
        .isFirst('group_created')
        .then((first) => track('group_created', { template: TEMPLATE_OF[kind], first }))
        .catch(() => undefined);
      // Recién creado, lo lógico es invitar: se abre el grupo y, encima, la invitación.
      router.replace({ pathname: '/grupos/[id]', params: { id } });
      router.push({ pathname: '/grupos/[id]/invitar', params: { id } });
    } catch (e) {
      setError(groupErrorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        {t.groups.new.title}
      </Text>
      <TextField
        label={t.groups.new.name}
        placeholder={t.groups.new.namePlaceholder}
        value={name}
        onChangeText={setName}
        maxLength={60}
        autoFocus
        returnKeyType="done"
      />
      <ChipGroup label={t.groups.new.kind} options={kindOptions} value={kind} onChange={setKind} />
      <Text variant="caption" tone="muted">
        {t.groups.kindHints[kind]}
      </Text>
      <ChipGroup
        label={t.groups.new.currency}
        options={currencies.map((c) => ({ value: c, label: c }))}
        value={currency}
        onChange={setCurrency}
      />
      <ListRow
        label={t.groups.new.approval}
        hint={t.groups.new.approvalHint}
        value={requiresApproval}
        onValueChange={setApproval}
      />
      <Notice message={error} />
      <Button label={t.groups.new.submit} loading={busy} onPress={submit} />
    </Screen>
  );
}
