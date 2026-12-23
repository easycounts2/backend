import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Amount, Button, Section, Notice, Screen, Text, TextField } from '@/components/ui';
import { parseAmount } from '@/domain';
import { decidePreapproval, expenseErrorMessage, requestPreapproval } from '@/features/expenses/api';
import { useLedger } from '@/features/expenses/hooks';
import { formatDateEs } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { canWrite, myMember } from '@/features/groups/rules';
import { LoadState } from '@/components/LoadState';
import { useNoMessages } from '@/features/safety/api';
import { PhrasePicker } from '@/features/safety/PhrasePicker';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';

export default function Preapprovals() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading: groupLoading, error: groupError, reload: reloadGroup } = useGroup(id);
  const { data, loading, error, reload } = useLedger(id);
  const [description, setDescription] = useState('');
  const [max, setMax] = useState('');
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const { on: quiet } = useNoMessages(id);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  if (!group || (loading && data.preapprovals.length === 0 && data.balances.length === 0)) {
    return (
      <LoadState
        loading={groupLoading || loading}
        error={groupError ?? error}
        onRetry={() => {
          void reloadGroup();
          void reload();
        }}
      />
    );
  }

  const p = t.expenses.preapprovals;
  const me = myMember(group, session?.user.id ?? null);
  const writer = canWrite(me?.role, isGuest) && !group.archived_at;
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const cents = parseAmount(max);

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ message: ok, tone: 'info' });
      setRejecting(null);
      setReason('');
      await reload();
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={p.title}>
      <Stack.Screen options={{ title: p.title }} />
      <Text variant="display" accessibilityRole="header">
        {p.title}
      </Text>
      <Text tone="muted">{p.intro}</Text>
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}

      {writer ? (
        <Section inset label={p.request}>
          <TextField label={p.description} value={description} onChangeText={setDescription} maxLength={120} />
          <TextField
            label={p.maxAmount}
            value={max}
            onChangeText={setMax}
            keyboardType="decimal-pad"
            inputMode="decimal"
            error={max && (cents === null || cents <= 0) ? t.expenses.form.errors.amount : null}
          />
          <Button
            label={p.send}
            loading={busy}
            disabled={!description.trim() || !cents || cents <= 0}
            onPress={() =>
              act(async () => {
                await requestPreapproval({
                  groupId: group.id,
                  description: description.trim(),
                  maxAmountCents: cents!,
                  category: null,
                  note: null,
                });
                setDescription('');
                setMax('');
              }, p.sent)
            }
          />
        </Section>
      ) : null}

      {data.preapprovals.length === 0 ? <Text tone="muted">{p.empty}</Text> : null}
      {data.preapprovals.map((pre) => {
        const mine = pre.requested_by_member === me?.id;
        const pending = pre.status === 'pending' && writer;
        return (
          <Section inset key={pre.id}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text variant="bodyStrong">{pre.description}</Text>
                <Text variant="caption" tone="muted">
                  {[
                    p.requestedBy(names.get(pre.requested_by_member) ?? '?'),
                    formatDateEs(pre.created_at),
                    p.status[pre.status],
                  ].join(' · ')}
                </Text>
                {pre.decision_reason ? <Text tone="danger">{pre.decision_reason}</Text> : null}
              </View>
              <Amount cents={pre.max_amount_cents} currency={group.currency} />
            </View>
            {pending && !mine && rejecting !== pre.id ? (
              <View style={styles.row}>
                <Button
                  label={p.approve}
                  style={styles.flex}
                  loading={busy}
                  onPress={() => act(() => decidePreapproval(pre.id, true), p.decided)}
                />
                <Button label={p.reject} variant="secondary" style={styles.flex} onPress={() => setRejecting(pre.id)} />
              </View>
            ) : null}
            {rejecting === pre.id ? (
              <View style={styles.gap}>
                {quiet ? (
                  <PhrasePicker kind="reason" label={p.reason} value={reason} onChange={setReason} />
                ) : (
                  <TextField label={p.reason} value={reason} onChangeText={setReason} maxLength={300} autoFocus />
                )}
                <View style={styles.row}>
                  <Button
                    label={t.expenses.detail.cancel}
                    variant="ghost"
                    style={styles.flex}
                    onPress={() => setRejecting(null)}
                  />
                  <Button
                    label={p.reject}
                    variant="danger"
                    style={styles.flex}
                    loading={busy}
                    disabled={reason.trim().length < 3}
                    onPress={() => act(() => decidePreapproval(pre.id, false, reason.trim()), p.decided)}
                  />
                </View>
              </View>
            ) : null}
            {pending && mine ? (
              <Button
                label={p.cancel}
                variant="ghost"
                onPress={() => act(() => decidePreapproval(pre.id, null), p.decided)}
              />
            ) : null}
          </Section>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
