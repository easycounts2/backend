import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ChipGroup, ListRow, Notice, Screen, Text, TextField } from '@/components/ui';
import { BANK_READY } from '@/features/bank/available';
import { createGroup, groupErrorMessage, redeemReferral } from '@/features/groups/api';
import { normalizeReferralCode } from '@/features/billing/plans';
import { KindPicker } from '@/features/groups/KindPicker';
import { CURRENCIES, GROUP_KINDS } from '@/features/groups/kinds';
import type { GroupKind } from '@/features/groups/types';
import { templateBrings } from '@/features/home/words';
import { readPreset } from '@/features/onboarding/plan';
import { filmStore } from '@/features/film';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { TEMPLATE_OF } from '@/lib/analytics/mapping';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { space } from '@/theme';

export default function NewGroup() {
  const { session } = useAuth();
  const { profile } = useProfile();
  const params = useLocalSearchParams();
  const [preset] = useState(() => readPreset(params));
  const [name, setName] = useState('');
  const [kind, setKind] = useState<GroupKind>(preset?.kind ?? GROUP_KINDS.find((k) => k === params.kind) ?? 'piso');
  const [currency, setCurrency] = useState<string>(profile?.default_currency ?? 'EUR');
  const [approval, setApproval] = useState<boolean | null>(null);
  const [code, setCode] = useState('');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requiresApproval = approval ?? kind === 'coparentalidad';
  const currencies = CURRENCIES.includes(currency as (typeof CURRENCIES)[number])
    ? CURRENCIES
    : [currency, ...CURRENCIES];

  async function submit() {
    const finalName = name.trim() || t.groups.new.suggested[kind];
    const referral = code.trim() ? normalizeReferralCode(code) : null;
    if (code.trim() && !referral) return setError(t.premium.codeInvalid);
    setBusy(true);
    setError(null);
    try {
      const id = await createGroup({ name: finalName, kind, currency, requiresApproval });
      // Un código que no vale no impide crear el grupo: el grupo ya existe y no se pierde nada.
      if (referral) await redeemReferral(id, referral).catch(() => undefined);
      void Promise.all([analytics.isFirst('group_created'), filmStore.outcome(session?.user.id)])
        .then(([first, film]) => track('group_created', { template: TEMPLATE_OF[kind], first, film }))
        .catch(() => undefined);
      // Recién creado, lo lógico es invitar: se abre el grupo y, encima, la invitación.
      router.replace({ pathname: '/grupos/[id]', params: { id } });
      if (BANK_READY && preset?.start === 'bank') router.push('/movimientos/conectar');
      else router.push({ pathname: '/grupos/[id]/invitar', params: { id } });
    } catch (e) {
      setError(groupErrorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Screen title={t.groups.new.title}>
      <Text variant="display" accessibilityRole="header">
        {t.groups.new.title}
      </Text>
      {/* Primero para qué es: de ahí salen el nombre propuesto y lo que trae el grupo. */}
      <KindPicker value={kind} onChange={setKind} />
      <View accessibilityLiveRegion="polite" style={styles.kind}>
        <Text tone="muted">{t.groups.kindHints[kind]}</Text>
        <Text variant="caption">{t.home.brings(templateBrings(kind))}</Text>
      </View>
      <TextField
        label={t.groups.new.name}
        placeholder={t.groups.new.suggested[kind]}
        hint={name.trim() ? undefined : t.groups.new.suggestedHint(t.groups.new.suggested[kind])}
        value={name}
        onChangeText={setName}
        maxLength={60}
        returnKeyType="done"
      />
      {preset?.split === 'percent' ? <Notice tone="info" message={t.onboarding.percentLater} /> : null}
      <Notice message={error} />
      <Button label={t.groups.new.submit} loading={busy} onPress={submit} />
      {/* Con lo propuesto basta: esto se abre solo si hace falta cambiarlo. */}
      <View>
        <ListRow
          label={t.groups.new.fold}
          hint={
            more
              ? undefined
              : [currency, requiresApproval ? t.groups.new.approvalOn : t.groups.new.approvalOff].join(' · ')
          }
          expanded={more}
          onPress={() => setMore(!more)}
        />
        {more ? (
          <View style={styles.more}>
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
            <TextField
              label={t.premium.codeLabel}
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ kind: { gap: space.xs }, more: { gap: space.lg, paddingTop: space.sm } });
