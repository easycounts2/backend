import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { LoadState } from '@/components/LoadState';
import { Button, Notice, Screen, Text } from '@/components/ui';
import { expenseErrorMessage } from '@/features/expenses/api';
import { buildCsv, buildReportHtml, exportFileName } from '@/features/expenses/export';
import { useLedger } from '@/features/expenses/hooks';
import { formatDateEs, isoDate } from '@/features/expenses/rules';
import { shareCsv, sharePdf } from '@/features/expenses/share';
import { useGroup } from '@/features/groups/hooks';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';

/** Todo lo del grupo en un archivo, gratis y de un toque. Lee la lista entera, no el último vistazo. */
export default function ExportGroup() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: group, loading: groupLoading, error: groupError, reload: reloadGroup } = useGroup(id);
  const { data, loading, error, reload } = useLedger(id);
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const x = t.expenses.export;

  // Sin los datos no se exporta: un archivo vacío parecería que no hay gastos.
  if (!group || (!data.balances.length && (loading || error)))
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

  async function run(kind: 'csv' | 'pdf') {
    setBusy(kind);
    setFailed(null);
    try {
      const started = Date.now();
      const today = isoDate();
      if (kind === 'csv') await shareCsv(exportFileName(group!.name, 'csv', today), buildCsv(group!, data));
      else await sharePdf(buildReportHtml(group!, data, formatDateEs(today)));
      track('export_done', { format: kind, duration: Date.now() - started });
    } catch (e) {
      setFailed(expenseErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen title={x.title}>
      <Stack.Screen options={{ title: x.title }} />
      <Text variant="label" tone="muted">
        {group.name}
      </Text>
      <Text variant="display" accessibilityRole="header">
        {t.home.more.export}
      </Text>
      <Notice message={failed ?? error} />
      <Button label={x.pdf} loading={busy === 'pdf'} disabled={busy !== null} onPress={() => void run('pdf')} />
      <Button
        label={x.csv}
        variant="secondary"
        loading={busy === 'csv'}
        disabled={busy !== null}
        onPress={() => void run('csv')}
      />
      <Text variant="caption" tone="muted">
        {x.hint}
      </Text>
    </Screen>
  );
}
