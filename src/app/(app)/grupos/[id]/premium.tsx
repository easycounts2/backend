import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SplitCircle } from '@/components/brand';
import { Button, Card, Notice, Screen, Text } from '@/components/ui';
import { formatCents } from '@/domain/money';
import { useGroupBilling } from '@/features/billing/hooks';
import { daysLeft, PREMIUM_FEATURES, yearlySavingPercent } from '@/features/billing/plans';
import { groupErrorMessage } from '@/features/groups/api';
import { t } from '@/i18n';
import { formatDateEs } from '@/features/expenses/rules';
import { supabase } from '@/lib/supabase';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { space } from '@/theme';

/** Pase del grupo: precio, qué incluye, cuánto queda y días ganados invitando. */
export default function PremiumScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const billing = useGroupBilling(id);
  const p = t.premium;
  const { config, entitlement } = billing;
  const left = daysLeft(entitlement);
  const [code, setCode] = useState<string | null>(null);
  const [credit, setCredit] = useState(0);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadReferral = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from('referral_codes').select('code, credit_days').maybeSingle();
    setCode(data?.code ?? null);
    setCredit(data?.credit_days ?? 0);
  }, []);
  useFocusLoad(loadReferral);

  async function createCode() {
    if (!supabase) return;
    const { data, error } = await supabase.rpc('mi_codigo_referido');
    if (error) return setNotice({ message: groupErrorMessage(error), tone: 'danger' });
    setCode(data);
  }

  async function applyCredit() {
    if (!supabase || !id || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc('usar_dias_referido', { p_group: id });
    setBusy(false);
    if (error) return setNotice({ message: groupErrorMessage(error), tone: 'danger' });
    setNotice({ message: p.creditUsed(credit), tone: 'info' });
    await Promise.all([billing.reload(), loadReferral()]);
  }

  const status = !config.enabled
    ? p.statusFree
    : left > 0
      ? p.statusUntil(p.sources[entitlement!.source], formatDateEs(entitlement!.premium_until.slice(0, 10)), left)
      : p.statusNone;

  return (
    <Screen title={p.title}>
      <Stack.Screen options={{ title: p.title }} />
      <View style={styles.hero}>
        <SplitCircle size={72} fraction={0.5} settle={billing.premium} />
        <Text variant="title" style={styles.center}>
          {p.headline}
        </Text>
        <Text tone="muted" style={styles.center}>
          {status}
        </Text>
      </View>

      <Card style={styles.gap}>
        <Text variant="label" tone="muted">
          {p.price}
        </Text>
        <Text variant="bodyStrong">{p.monthly(formatCents(config.monthly_cents, config.currency))}</Text>
        <Text variant="bodyStrong">
          {p.yearly(formatCents(config.yearly_cents, config.currency), yearlySavingPercent(config))}
        </Text>
        <Text tone="muted">{p.perGroup}</Text>
        <Button label={p.buy} disabled onPress={() => undefined} />
        <Text variant="caption" tone="muted">
          {p.buySoon}
        </Text>
      </Card>

      <Card style={styles.gap}>
        <Text variant="label" tone="muted">
          {p.included}
        </Text>
        {PREMIUM_FEATURES.map((f) => (
          <Text key={f}>· {p.features[f]}</Text>
        ))}
        <Text variant="label" tone="muted" style={styles.top}>
          {p.alwaysFree}
        </Text>
        <Text tone="muted">{p.freeList}</Text>
      </Card>

      <Card style={styles.gap}>
        <Text variant="label" tone="muted">
          {p.referralTitle}
        </Text>
        <Text tone="muted">{p.referralBody(config.referral_days)}</Text>
        {code ? (
          <Text variant="title" selectable>
            {code}
          </Text>
        ) : (
          <Button label={p.referralCreate} variant="secondary" onPress={() => void createCode()} />
        )}
        {credit > 0 ? <Button label={p.creditUse(credit)} loading={busy} onPress={() => void applyCredit()} /> : null}
      </Card>

      <Notice message={notice?.message} tone={notice?.tone} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  center: { textAlign: 'center' },
  gap: { gap: space.sm },
  top: { marginTop: space.md },
});
