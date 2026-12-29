import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Button, Checkbox, Notice, Rule, Screen, SkeletonList, Text } from '@/components/ui';
import { decideExpense, expenseErrorMessage } from '@/features/expenses/api';
import { acceptAll, awaitingMe, myShare } from '@/features/expenses/bulk';
import { useLedger } from '@/features/expenses/hooks';
import { isoDate } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { myMember } from '@/features/groups/rules';
import { dayWords } from '@/features/home/words';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { useMoney } from '@/lib/discreet';
import { space, touchTarget } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

/**
 * Aceptar varios gastos a la vez. Nada viene marcado: cada importe y tu parte están a la vista, y aceptar
 * sigue siendo una decisión tuya. Rechazar o preguntar se hace abriendo el gasto, porque pide un motivo.
 */
export default function ReviewMany() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { data: group, loading, error, reload } = useGroup(id);
  const ledger = useLedger(id);
  const money = useMoney();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  if (!group) return <LoadState loading={loading} error={error} onRetry={() => void reload()} />;

  const r = t.expenses.review;
  const me = myMember(group, session?.user.id ?? null);
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const waiting = group.archived_at ? [] : awaitingMe(ledger.data.expenses, me?.id);
  const chosen = waiting.filter((e) => picked.has(e.id));
  const share = chosen.reduce((sum, e) => sum + myShare(e, me?.id), 0);
  const all = waiting.length > 0 && chosen.length === waiting.length;

  function toggle(expenseId: string, on: boolean) {
    const next = new Set(picked);
    if (on) next.add(expenseId);
    else next.delete(expenseId);
    setPicked(next);
  }

  async function accept() {
    if (progress || !chosen.length) return;
    setNotice(null);
    setProgress({ done: 0, of: chosen.length });
    const result = await acceptAll(
      chosen,
      (e) => decideExpense(e, true),
      (done) => setProgress({ done, of: chosen.length }),
    );
    if (result.accepted.length) {
      analytics
        .isFirst('expense_decided')
        .then((first) => track('expense_decided', { decision: 'accepted', first }))
        .catch(() => undefined);
    }
    await ledger.reload();
    setPicked(new Set());
    setProgress(null);
    const left = chosen.length - result.accepted.length;
    setNotice(
      left
        ? {
            message: r.partial(result.accepted.length, left, expenseErrorMessage(result.failed[0]?.error)),
            tone: 'danger',
          }
        : { message: r.done(result.accepted.length), tone: 'info' },
    );
  }

  const dock = waiting.length ? (
    <Button
      label={
        progress
          ? r.working(progress.done, progress.of)
          : chosen.length
            ? r.accept(chosen.length, money(share, group.currency))
            : r.pick
      }
      disabled={!chosen.length || Boolean(progress)}
      onPress={() => void accept()}
    />
  ) : (
    <Button label={t.expenses.detail.toGroup} variant="secondary" onPress={() => goBackOr(`/grupos/${group.id}`)} />
  );

  return (
    <Screen title={r.title} dock={dock}>
      <Stack.Screen options={{ title: r.title }} />
      <Text variant="display" accessibilityRole="header">
        {ledger.loading && !waiting.length ? r.title : r.head(waiting.length)}
      </Text>
      {waiting.length ? <Text tone="muted">{r.intro}</Text> : null}
      <View accessibilityLiveRegion="polite">{notice ? <Notice {...notice} /> : null}</View>
      <Notice message={ledger.error} />
      {ledger.error ? <Button label={t.common.retry} variant="ghost" onPress={() => void ledger.reload()} /> : null}
      {ledger.loading && !waiting.length ? <SkeletonList rows={3} /> : null}
      {waiting.length ? (
        <View>
          <Checkbox
            label={r.all}
            checked={all}
            onChange={(on) => setPicked(new Set(on ? waiting.map((e) => e.id) : []))}
          />
          <Rule />
          {waiting.map((e) => (
            <View key={e.id}>
              <View style={styles.item}>
                <Checkbox
                  label={r.row(e.description, money(e.amount_cents, e.currency), money(myShare(e, me?.id), e.currency))}
                  checked={picked.has(e.id)}
                  onChange={(on) => toggle(e.id, on)}>
                  <View style={styles.what}>
                    <Text variant="bodyStrong" style={styles.flex}>
                      {e.description}
                    </Text>
                    <View style={styles.sums}>
                      <Text variant="amount">{money(e.amount_cents, e.currency)}</Text>
                      <Text variant="caption" tone="muted">
                        {t.home.list.share(money(myShare(e, me?.id), e.currency))}
                      </Text>
                    </View>
                  </View>
                </Checkbox>
                <View style={styles.meta}>
                  <Text variant="caption" tone="muted" style={styles.flex}>
                    {[
                      dayWords(e.spent_at, isoDate()),
                      t.expenses.list.paidBy(names.get(e.payers[0]?.member_id ?? '') ?? '?'),
                      e.receipt_path ? r.hasReceipt : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={r.openLabel(e.description)}
                    onPress={() =>
                      router.push({
                        pathname: '/grupos/[id]/gasto/[expenseId]',
                        params: { id: group.id, expenseId: e.id },
                      })
                    }
                    style={styles.open}>
                    <Text variant="caption" tone="primary">
                      {r.open}
                    </Text>
                  </Pressable>
                </View>
              </View>
              <Rule />
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { paddingTop: space.sm },
  // Alineado con el texto de la casilla.
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: 24 + space.md },
  what: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  sums: { alignItems: 'flex-end' },
  flex: { flex: 1 },
  open: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: space.sm },
});
