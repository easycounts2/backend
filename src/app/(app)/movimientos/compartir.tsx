import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DemoBanner } from '@/components/DemoBanner';
import { Mark, useMarkSize } from '@/components/brand';
import {
  Amount,
  Avatar,
  Button,
  ChipGroup,
  Notice,
  Rule,
  Screen,
  Section,
  ScreenSkeleton,
  Text,
  TextField,
} from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import { useShareGroups } from '@/features/bank/demoGroups';
import { useBank } from '@/features/bank/hooks';
import { clock, isShareable, previewForGroup, UNDO_SECONDS } from '@/features/bank/rules';
import { sharePeople, shareSplit, shareTransaction, unshareTransaction } from '@/features/bank/share';
import { isRunning } from '@/features/expenses/agreement';
import { expenseErrorMessage } from '@/features/expenses/api';
import { categoryLabel } from '@/features/expenses/categories';
import { formatDateEs } from '@/features/expenses/rules';
import { useAgreement } from '@/features/expenses/useAgreement';
import { canWrite, myMember } from '@/features/groups/rules';
import { ExpenseMark } from '@/features/ledger/ExpenseMark';
import { t } from '@/i18n';
import { space } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

/**
 * Compartir un cargo del banco con un grupo: siempre con confirmación, vista previa exacta de lo que
 * verá el grupo y «Deshacer» durante 30 segundos. Nunca se comparte nada sin este paso.
 */
export default function ShareMovement() {
  const { tx: txId, group: suggestedGroup } = useLocalSearchParams<{ tx: string; group?: string }>();
  const bank = useBank();
  const size = Math.min(useMarkSize(460), 300);
  const { data: groups, loading: loadingGroups } = useShareGroups(bank);
  const [groupId, setGroupId] = useState<string | null>(suggestedGroup ?? null);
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

  const userId = bank.userId;
  const demo = bank.connection?.mode === 'demo';
  const writable = groups.filter((g) => !g.archived_at && canWrite(myMember(g, userId)?.role));
  const group = writable.find((g) => g.id === (groupId ?? (writable.length === 1 ? writable[0].id : null)));
  const { agreement } = useAgreement(demo ? undefined : group?.id);

  const tx = bank.transactions.find((x) => x.id === txId);
  if (bank.loading || bank.syncing || loadingGroups) {
    return (
      <Screen>
        <ScreenSkeleton />
      </Screen>
    );
  }

  if (done) {
    const left = Math.max(0, Math.ceil((done.until - now) / 1000));
    return (
      <Screen title={s.title}>
        <Stack.Screen options={{ title: s.title }} />
        <Text variant="display" accessibilityRole="header" accessibilityLiveRegion="polite">
          {s.done}
        </Text>
        {demo ? <Text>{t.movements.sample.shared}</Text> : null}
        <Mark size={200} settle />
        <Notice tone={notice?.tone ?? 'info'} message={notice?.message} />
        {demo ? null : (
          <Button
            label={s.seeExpense}
            onPress={() =>
              router.replace({
                pathname: '/grupos/[id]/gasto/[expenseId]',
                params: { id: done.groupId, expenseId: done.expenseId },
              })
            }
          />
        )}
        {left > 0 ? <Button label={s.undo(left)} variant="ghost" loading={busy} onPress={undo} /> : null}
        {tx && bank.inbox.shared[tx.id] ? (
          <Button
            label={t.movements.shareRules.fromShare}
            variant="ghost"
            onPress={() =>
              router.push({
                pathname: '/movimientos/reglas',
                params: {
                  merchant: previewForGroup(tx).description.split(' ')[0].toLocaleLowerCase('es-ES'),
                  group: done.groupId,
                  category: tx.suggestedCategory ?? undefined,
                },
              })
            }
          />
        ) : null}
        <Button label={t.common.back} variant={demo ? 'primary' : 'ghost'} onPress={() => goBackOr('/movimientos')} />
      </Screen>
    );
  }

  if (!tx || !isShareable(tx)) {
    return (
      <Screen>
        <Notice message={s.notFound} />
        <Button label={t.common.back} variant="secondary" onPress={() => goBackOr('/movimientos')} />
      </Screen>
    );
  }
  if (bank.inbox.shared[tx.id]) {
    return (
      <Screen>
        <Notice tone="info" message={s.already} />
        <Button label={t.common.back} variant="secondary" onPress={() => goBackOr('/movimientos')} />
      </Screen>
    );
  }

  const preview = previewForGroup(tx);
  const description = (concept ?? preview.description).trim();
  const me = group ? myMember(group, userId) : null;
  const people = group ? sharePeople(group) : [];
  const shown = group && me ? shareSplit(group, me.id, preview.amountCents) : null;
  const split = shown?.split ?? {};

  async function share() {
    if (!group || !me || !tx || !userId) return;
    setBusy(true);
    setNotice(null);
    try {
      const { expenseId, inbox } = await shareTransaction({ tx, group, userId, description, clientKey });
      await bank.saveInbox(inbox);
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
      await bank.saveInbox(await unshareTransaction(userId, tx.id, done.expenseId, s.undoReason));
      setNotice({ message: demo ? t.movements.sample.undone : s.undone, tone: 'info' });
      setDone({ ...done, until: 0 });
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  const mine = me ? (split[me.id] ?? 0) : 0;
  return (
    <Screen
      dock={
        <Button
          label={s.confirm}
          disabled={!group || !me || description.length === 0 || busy}
          loading={busy}
          onPress={share}
        />
      }>
      <Stack.Screen options={{ title: s.title }} />
      <Text variant="display" accessibilityRole="header">
        {s.title}
      </Text>
      {demo ? <DemoBanner /> : null}
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}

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

      {group ? (
        <View style={styles.circle}>
          <ExpenseMark
            size={size}
            mine={mine}
            total={preview.amountCents}
            others={people.length - 1}
            currency={tx.currency as CurrencyCode}
            status="pending"
          />
        </View>
      ) : null}

      <Section label={s.previewTitle}>
        <View style={styles.block}>
          <TextField
            label={s.concept}
            value={concept ?? preview.description}
            onChangeText={setConcept}
            maxLength={120}
          />
          <View style={styles.row}>
            <Text style={styles.flex}>{[formatDateEs(preview.date), categoryLabel(preview.category)].join(' · ')}</Text>
            <Amount cents={preview.amountCents} currency={tx.currency} />
          </View>
          <Text variant="bodyStrong">{s.notShown}</Text>
          <Text variant="caption" tone="muted">
            {s.receipt}: {s.receiptNo}
          </Text>
        </View>
      </Section>

      {group ? (
        <Section label={shown?.kind === 'percent' ? t.expenses.form.agreed : s.split}>
          {people.map((p) => (
            <Fragment key={p.id}>
              <View style={styles.person}>
                <Avatar name={p.display_name} size={40} />
                <Text variant="bodyStrong" style={styles.flex}>
                  {p.id === me?.id ? t.groups.you : p.display_name}
                </Text>
                <Amount cents={split[p.id] ?? 0} currency={tx.currency} />
              </View>
              <Rule />
            </Fragment>
          ))}
          <Text variant="caption" tone="muted" style={styles.foot}>
            {`${s.splitHint} ${isRunning(agreement, null) ? s.autoAccept : s.approval}`}
          </Text>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  circle: { marginHorizontal: -space.sm, alignItems: 'center' },
  block: { gap: space.md, paddingVertical: space.lg },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  person: { flexDirection: 'row', gap: space.md, alignItems: 'center', minHeight: 64 },
  foot: { paddingTop: space.md },
  flex: { flex: 1 },
});
