import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { GuestBanner } from '@/components/GuestBanner';
import { Amount, Button, Section, Notice, Screen, Text } from '@/components/ui';
import { splitExpense } from '@/domain';
import { expenseErrorMessage, saveExpense } from '@/features/expenses/api';
import { buildImport, type ImportRow } from '@/features/expenses/importCsv';
import { formatDateEs } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, myMember } from '@/features/groups/rules';
import { LoadState } from '@/components/LoadState';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

type Keyed = ImportRow & { key: string; saved: boolean };

async function readText(uri: string): Promise<string> {
  if (Platform.OS === 'web') return (await fetch(uri)).text();
  return new File(uri).text();
}

export default function ImportExpenses() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading: groupLoading, error: groupError, reload: reloadGroup } = useGroup(id);
  const [rows, setRows] = useState<Keyed[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);
  const s = t.expenses.importCsv;

  if (!group) {
    return (
      <LoadState
        loading={groupLoading}
        error={groupError}
        onRetry={() => {
          void reloadGroup();
        }}
      />
    );
  }
  const me = myMember(group, session?.user.id ?? null);
  if (!canWrite(me?.role, isGuest) || group.archived_at) {
    return <Screen>{isGuest ? <GuestBanner /> : <Notice message={t.groups.detail.readOnly} />}</Screen>;
  }
  const people = activeMembers(group).filter((m) => m.role !== 'observer');
  const valid = rows?.filter((r) => !r.error) ?? [];
  const pending = valid.filter((r) => !r.saved);

  async function pick() {
    setNotice(null);
    const res = await DocumentPicker.getDocumentAsync({
      type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel'],
      copyToCacheDirectory: true,
    });
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return;
    try {
      const built = buildImport(await readText(asset.uri), people);
      if (built.error) {
        setRows(null);
        return setNotice({ message: built.error, tone: 'danger' });
      }
      // Una clave por fila: si se corta a medias y se vuelve a pulsar, no se duplica nada.
      setRows(built.rows.map((r) => ({ ...r, key: Crypto.randomUUID(), saved: false })));
    } catch {
      setNotice({ message: s.errors.read, tone: 'danger' });
    }
  }

  async function importAll() {
    if (!rows || !me) return;
    const todo = rows.filter((r) => !r.error && !r.saved);
    let done = 0;
    setNotice(null);
    setProgress({ done, total: todo.length });
    const savedKeys = new Set<string>();
    try {
      for (const r of todo) {
        const split = splitExpense(r.amountCents!, { kind: 'equal', members: people.map((p) => p.id) });
        await saveExpense({
          groupId: group!.id,
          description: r.description,
          amountCents: r.amountCents!,
          payers: [{ member_id: r.payerId!, amount_cents: r.amountCents! }],
          shares: people.map((p) => ({ member_id: p.id, amount_cents: split[p.id] ?? 0 })),
          split: 'equal',
          category: r.category,
          spentAt: r.date!,
          note: null,
          isExtraordinary: false,
          preapprovalId: null,
          clientKey: r.key,
        });
        savedKeys.add(r.key);
        done++;
        setProgress({ done, total: todo.length });
      }
      setNotice({ message: s.done(done), tone: 'info' });
    } catch (e) {
      setNotice({ message: `${s.partial(done, todo.length)} ${expenseErrorMessage(e)}`, tone: 'danger' });
    } finally {
      setRows((prev) => prev?.map((r) => (savedKeys.has(r.key) ? { ...r, saved: true } : r)) ?? null);
      setProgress(null);
    }
  }

  return (
    <Screen title={s.title}>
      <Stack.Screen options={{ title: s.title }} />
      <Text variant="display" accessibilityRole="header">
        {s.title}
      </Text>
      <Text tone="muted">{s.intro}</Text>
      <Text tone="muted">{s.split}</Text>
      <Button label={s.pick} variant="secondary" onPress={pick} disabled={!!progress} />
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}

      {rows ? (
        <>
          <Text variant="bodyStrong">{s.ready(valid.length, rows.length - valid.length)}</Text>
          <Section inset>
            {rows.map((r) => (
              <View key={r.key} style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="bodyStrong" numberOfLines={1} tone={r.error ? 'danger' : undefined}>
                    {r.description || '—'}
                  </Text>
                  <Text variant="caption" tone={r.error ? 'danger' : 'muted'}>
                    {[
                      s.line(r.line),
                      r.date ? formatDateEs(r.date) : null,
                      r.error ?? r.payerName,
                      r.saved ? '✓' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                {r.amountCents ? <Amount cents={r.amountCents} currency={group.currency} /> : null}
              </View>
            ))}
          </Section>
          {progress ? <Text accessibilityLiveRegion="polite">{s.progress(progress.done, progress.total)}</Text> : null}
          {pending.length > 0 ? (
            <Button label={s.confirm(pending.length)} loading={!!progress} onPress={importAll} />
          ) : (
            <Button label={t.common.back} variant="secondary" onPress={() => goBackOr(`/grupos/${id}`)} />
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  flex: { flex: 1 },
});
