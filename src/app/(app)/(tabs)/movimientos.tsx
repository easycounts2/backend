import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { DemoBanner } from '@/components/DemoBanner';
import { Amount, Button, Card, Logo, Notice, Screen, Text } from '@/components/ui';
import { connectionStatus, daysLeft, isShareable, previewForGroup, visibleInbox } from '@/features/bank/rules';
import { useBank } from '@/features/bank/hooks';
import { updateInbox } from '@/features/bank/store';
import { formatDateEs } from '@/features/expenses/rules';
import { useGroups } from '@/features/groups/hooks';
import { t } from '@/i18n/es';
import { space } from '@/theme';

/** Bandeja privada de movimientos sobre la capa bancaria intercambiable (hoy, solo modo demo). */
export default function Movements() {
  const bank = useBank();
  const { data: groups } = useGroups();
  const [showHidden, setShowHidden] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const m = t.movements;

  if (bank.loading) {
    return (
      <Screen>
        <ActivityIndicator accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }

  const c = bank.connection;
  const status = connectionStatus(c);

  if (!c) {
    return (
      <Screen>
        <Text variant="title" accessibilityRole="header">
          {m.title}
        </Text>
        <Notice tone="info" message={notice} />
        <Card style={styles.gap}>
          <Logo size={40} />
          <Text variant="heading">{m.intro.title}</Text>
          <Text>{m.intro.body}</Text>
          {m.intro.points.map((p) => (
            <Text key={p} tone="muted">
              · {p}
            </Text>
          ))}
        </Card>
        <Text tone="muted">{m.intro.realNotYet}</Text>
        <Button label={m.intro.tryDemo} onPress={() => router.push('/movimientos/conectar')} />
      </Screen>
    );
  }

  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? '—';
  const items = visibleInbox(bank.transactions, bank.inbox, showHidden);
  const hiddenCount = bank.transactions.filter((x) => bank.inbox.hidden.includes(x.id)).length;

  async function toggleHidden(id: string) {
    if (!bank.userId) return;
    const next = await updateInbox(bank.userId, (s) => ({
      ...s,
      hidden: s.hidden.includes(id) ? s.hidden.filter((h) => h !== id) : [...s.hidden, id],
    }));
    await bank.saveInbox(next);
  }

  async function disconnect() {
    await bank.disconnect();
    setConfirmOff(false);
    setNotice(m.status.disconnected);
  }

  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        {m.title}
      </Text>
      {c.mode === 'demo' ? <DemoBanner /> : null}

      <Card style={styles.gap}>
        <Text variant="bodyStrong">{m.status.connected(c.institutionName)}</Text>
        <Text variant="caption" tone="muted">
          {[
            m.status.accounts(c.selectedAccountIds.length),
            c.lastSyncAt
              ? m.status.lastSync(
                  new Date(c.lastSyncAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }),
                )
              : m.status.neverSynced,
          ].join(' · ')}
        </Text>
        {status === 'expiring' ? <Notice tone="info" message={m.status.expiring(daysLeft(c))} /> : null}
        {status === 'expired' ? <Notice message={m.status.expired} /> : null}
        {status === 'error' ? <Notice message={m.status.error} /> : null}
        <View style={styles.row}>
          {status === 'expiring' || status === 'expired' ? (
            <Button label={m.status.renew} style={styles.flex} onPress={() => router.push('/movimientos/conectar')} />
          ) : (
            <Button
              label={m.status.sync}
              variant="secondary"
              style={styles.flex}
              loading={bank.syncing}
              onPress={bank.sync}
            />
          )}
          <Button label={m.status.disconnect} variant="ghost" style={styles.flex} onPress={() => setConfirmOff(true)} />
        </View>
        {confirmOff ? (
          <View style={styles.gap}>
            <Text variant="bodyStrong">{m.status.disconnectTitle}</Text>
            <Text tone="muted">{m.status.disconnectBody}</Text>
            <View style={styles.row}>
              <Button
                label={t.expenses.detail.cancel}
                variant="ghost"
                style={styles.flex}
                onPress={() => setConfirmOff(false)}
              />
              <Button label={m.status.disconnectConfirm} variant="danger" style={styles.flex} onPress={disconnect} />
            </View>
          </View>
        ) : null}
      </Card>

      {status !== 'expired' ? (
        <>
          <Text variant="label" tone="muted">
            {m.inbox.title}
          </Text>
          <Text variant="caption" tone="muted">
            {m.inbox.hint}
          </Text>
          <Card style={styles.gap}>
            {items.length === 0 ? <Text tone="muted">{m.inbox.empty}</Text> : null}
            {items.map((tx) => {
              const shared = bank.inbox.shared[tx.id];
              const hidden = bank.inbox.hidden.includes(tx.id);
              return (
                <View key={tx.id} style={styles.gap}>
                  <View style={styles.row}>
                    <View style={styles.flex}>
                      <Text variant="bodyStrong" numberOfLines={1}>
                        {previewForGroup(tx).description}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {[
                          formatDateEs(tx.date),
                          shared
                            ? m.inbox.sharedWith(groupName(shared.groupId))
                            : !isShareable(tx)
                              ? m.inbox.income
                              : hidden
                                ? m.inbox.hidden
                                : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <Amount cents={tx.amountCents} currency={tx.currency} signed />
                  </View>
                  {!shared ? (
                    <View style={styles.row}>
                      {isShareable(tx) && !hidden ? (
                        <Button
                          label={m.inbox.share}
                          variant="secondary"
                          style={styles.flex}
                          onPress={() => router.push({ pathname: '/movimientos/compartir', params: { tx: tx.id } })}
                        />
                      ) : null}
                      <Button
                        label={hidden ? m.inbox.unhide : m.inbox.hide}
                        variant="ghost"
                        style={styles.flex}
                        onPress={() => toggleHidden(tx.id)}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>
          {hiddenCount > 0 ? (
            <Button
              label={showHidden ? m.inbox.hideHidden : m.inbox.showHidden(hiddenCount)}
              variant="ghost"
              onPress={() => setShowHidden((v) => !v)}
            />
          ) : null}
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
