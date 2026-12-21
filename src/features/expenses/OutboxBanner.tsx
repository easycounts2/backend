import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Text, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { space } from '@/theme';

import { useOutbox } from './useOutbox';

/** Aviso de gastos guardados sin conexión: cuántos esperan, reintentar y los rechazados con su motivo. */
export function OutboxBanner({ groupId }: { groupId?: string }) {
  const { items, flush, remove } = useOutbox(groupId);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const o = t.expenses.outbox;
  if (!items.length) return null;
  const waiting = items.filter((x) => !x.failed);
  const failed = items.filter((x) => x.failed);
  return (
    <Card style={styles.gap} accessibilityLiveRegion="polite">
      {waiting.length ? (
        <>
          <Text>{o.pending(waiting.length)}</Text>
          <Button
            label={o.retry}
            variant="secondary"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              const n = await flush().catch(() => 0);
              setBusy(false);
              if (n) toast({ message: o.sent(n) });
            }}
          />
        </>
      ) : null}
      {failed.map((x) => (
        <View key={x.clientKey} style={styles.row}>
          <Text tone="danger" style={styles.flex}>
            {o.failed(x.input.description, x.failed ?? '')}
          </Text>
          <Button label={o.discard} variant="ghost" onPress={() => void remove(x.clientKey)} />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
