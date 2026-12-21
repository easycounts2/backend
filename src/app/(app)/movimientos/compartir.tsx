import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Amount, Button, Card, ChipGroup, Notice, Screen, Text, TextField } from '@/components/ui';
import { splitExpense } from '@/domain';
import { useBank } from '@/features/bank/hooks';
import { clock, isShareable, previewForGroup, UNDO_SECONDS } from '@/features/bank/rules';
import { updateInbox } from '@/features/bank/store';
import { deleteExpense, expenseErrorMessage, saveExpense } from '@/features/expenses/api';
import { categoryLabel } from '@/features/expenses/categories';
import { formatDateEs } from '@/features/expenses/rules';
import { useGroups } from '@/features/groups/hooks';
import { activeMembers, canWrite, myMember } from '@/features/groups/rules';
import { t } from '@/i18n/es';
import { space } from '@/theme';

/**
 * Compartir un cargo del banco con un grupo: siempre con confirmación, vista previa exacta de lo que
 * verá el grupo y «Deshacer» durante 30 segundos. Nunca se comparte nada sin este paso.
 */
export default function ShareMovement() {
  const { tx: txId } = useLocalSearchParams<{ tx: string }>();
  const bank = useBank();
  const { data: groups, loading: loadingGroups } = useGroups();
  const [groupId, setGroupId] = useState<string | null>(null);
  const [concept, setConcept] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);
  const [done, setDone] = useState<{ expenseId: string; groupId: string; until: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // Una clave por movimiento y visita: tocar dos veces «Compartir» crea un solo gasto.
  const [clientKey] = useState(() => Crypto.randomUUID());
  const s = t.movements.shareFlow;

  useEffect(() => {
    if (!done) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [done]);

  const tx = bank.transactions.find((x) => x.id === txId);
  if (bank.loading || bank.syncing || loadingGroups) {
    return (
      <Screen>
        <ActivityIndicator accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }

  const userId = bank.userId;
  const writable = groups.filter((g) => !g.archived_at && canWrite(myMember(g, userId)?.role));
  const group = writable.find((g) => g.id === (groupId ?? (writable.length === 1 ? writable[0].id : null)));

  if (done) {
    const left = Math.max(0, Math.ceil((done.until - now) / 1000));
    return (
      <Screen>
        <Stack.Screen options={{ title: s.title }} />
        <Notice tone={notice?.tone ?? 'info'} message={notice?.message ?? s.done} />
        <Button
          label={s.seeExpense}
          onPress={() =>
            router.replace({
              pathname: '/grupos/[id]/gasto/[expenseId]',
              params: { id: done.groupId, expenseId: done.expenseId },
            })
          }
        />
        {left > 0 ? <Button label={s.undo(left)} variant="ghost" loading={busy} onPress={undo} /> : null}
        <Button label={t.common.back} variant="ghost" onPress={() => router.back()} />
      </Screen>
    );
  }

  if (!tx || !isShareable(tx)) {
    return (
      <Screen>
        <Notice message={s.notFound} />
        <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }
  if (bank.inbox.shared[tx.id]) {
    return (
      <Screen>
        <Notice tone="info" message={s.already} />
        <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const preview = previewForGroup(tx);
  const description = (concept ?? preview.description).trim();
  const me = group ? myMember(group, userId) : null;
  const people = group ? activeMembers(group).filter((m) => m.role !== 'observer') : [];
  const split =
    people.length > 0 ? splitExpense(preview.amountCents, { kind: 'equal', members: people.map((p) => p.id) }) : {};

  async function share() {
    if (!group || !me || !tx || !userId) return;
    setBusy(true);
    setNotice(null);
    try {
      const expenseId = await saveExpense({
        groupId: group.id,
        description,
        amountCents: preview.amountCents,
        payers: [{ member_id: me.id, amount_cents: preview.amountCents }],
        shares: people.map((p) => ({ member_id: p.id, amount_cents: split[p.id] ?? 0 })),
        split: 'equal',
        category: preview.category,
        spentAt: preview.date,
        note: null,
        isExtraordinary: false,
        preapprovalId: null,
        clientKey,
      });
      const next = await updateInbox(userId, (st) => ({
        ...st,
        shared: { ...st.shared, [tx.id]: { groupId: group.id, expenseId, at: new Date().toISOString() } },
      }));
      await bank.saveInbox(next);
      setDone({ expenseId, groupId: group.id, until: clock() + UNDO_SECONDS * 1000 });
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!done || !userId || !tx) return;
    setBusy(true);
    try {
      await deleteExpense(done.expenseId, s.undoReason);
      const next = await updateInbox(userId, (st) => {
        const shared = { ...st.shared };
        delete shared[tx.id];
        return { ...st, shared };
      });
      await bank.saveInbox(next);
      setNotice({ message: s.undone, tone: 'info' });
      setDone({ ...done, until: 0 });
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: s.title }} />
      <Text variant="title" accessibilityRole="header">
        {s.title}
      </Text>

      {writable.length === 0 ? (
        <Notice message={s.noGroups} />
      ) : (
        <ChipGroup
          label={s.group}
          options={writable.map((g) => ({ value: g.id, label: g.name }))}
          value={group?.id ?? ''}
          onChange={setGroupId}
        />
      )}

      <Text variant="label" tone="muted">
        {s.previewTitle}
      </Text>
      <Card style={styles.gap}>
        <TextField label={s.concept} value={concept ?? preview.description} onChangeText={setConcept} maxLength={120} />
        <View style={styles.row}>
          <Text style={styles.flex}>{[formatDateEs(preview.date), categoryLabel(preview.category)].join(' · ')}</Text>
          <Amount cents={preview.amountCents} currency={tx.currency} />
        </View>
        <Text variant="caption" tone="muted">
          {s.receipt}: {s.receiptNo}
        </Text>
        <Text variant="caption" tone="muted">
          {s.notShown}
        </Text>
      </Card>

      {group ? (
        <>
          <Text variant="label" tone="muted">
            {s.split}
          </Text>
          <Card style={styles.gap}>
            {people.map((p) => (
              <View key={p.id} style={styles.row}>
                <Text style={styles.flex}>{p.display_name}</Text>
                <Amount cents={split[p.id] ?? 0} currency={tx.currency} />
              </View>
            ))}
            <Text variant="caption" tone="muted">
              {s.splitHint}
            </Text>
          </Card>
          <Text tone="muted">{group.auto_accept ? s.autoAccept : s.approval}</Text>
        </>
      ) : null}

      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
      <Button
        label={s.confirm}
        disabled={!group || !me || description.length === 0 || busy}
        loading={busy}
        onPress={share}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  flex: { flex: 1 },
});
