import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DemoBanner } from '@/components/DemoBanner';
import { Amount, Button, Card, ListRow, Logo, Notice, Screen, Spinner, Text, useToast } from '@/components/ui';
import {
  connectionStatus,
  daysLeft,
  isShareable,
  previewForGroup,
  UNDO_SECONDS,
  visibleInbox,
} from '@/features/bank/rules';
import { BankWaitlist } from '@/features/bank/BankWaitlist';
import { suggestionFor } from '@/features/bank/shareRules';
import { useAutoShare } from '@/features/bank/useAutoShare';
import { useBank } from '@/features/bank/hooks';
import { updateInbox } from '@/features/bank/store';
import { formatDateEs } from '@/features/expenses/rules';
import { useGroups } from '@/features/groups/hooks';
import { canWrite, myMember } from '@/features/groups/rules';
import { t } from '@/i18n';
import { space } from '@/theme';

/** Bandeja privada de movimientos sobre la capa bancaria intercambiable (hoy, solo modo demo). */
export default function Movements() {
  const bank = useBank();
  const { data: groups } = useGroups();
  const [showHidden, setShowHidden] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const toast = useToast();
  const auto = useAutoShare(bank, groups, UNDO_SECONDS);
  const [now, setNow] = useState(() => Date.now());
  const undoOpen = !!auto.recent && auto.recent.until > now;
  const m = t.movements;

  useEffect(() => {
    if (!auto.recent || auto.recent.until <= Date.now()) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [auto.recent]);

  if (bank.loading) {
    return (
      <Screen>
        <Spinner accessibilityLabel={t.common.loading} />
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
        <BankWaitlist />
        <Button label={m.intro.tryDemo} variant="secondary" onPress={() => router.push('/movimientos/conectar')} />
      </Screen>
    );
  }

  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? '—';
  const items = visibleInbox(bank.transactions, bank.inbox, showHidden);
  const hiddenCount = bank.transactions.filter((x) => bank.inbox.hidden.includes(x.id)).length;
  const allowed = groups.filter((g) => !g.archived_at && canWrite(myMember(g, bank.userId)?.role)).map((g) => g.id);
  const recentGroups = [...new Set(auto.recent?.items.map((i) => i.groupId) ?? [])];

  async function dismiss(id: string) {
    if (!bank.userId) return;
    const next = await updateInbox(bank.userId, (s) => ({ ...s, dismissed: [...(s.dismissed ?? []), id] }));
    await bank.saveInbox(next);
  }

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
          <Card>
            <ListRow
              label={m.shareRules.open}
              hint={m.shareRules.openHint(bank.rules.length)}
              onPress={() => router.push('/movimientos/reglas')}
            />
          </Card>
          {auto.recent && auto.recent.items.length > 0 ? (
            <Card style={styles.gap}>
              <Text accessibilityLiveRegion="polite">
                {recentGroups.length === 1
                  ? m.autoShare.done(auto.recent.items.length, groupName(recentGroups[0]))
                  : m.autoShare.doneMany(auto.recent.items.length)}
              </Text>
              {undoOpen ? (
                <Button
                  label={m.autoShare.undo(Math.ceil((auto.recent.until - now) / 1000))}
                  variant="secondary"
                  onPress={() => void auto.undo().then(() => setNotice(m.autoShare.undone))}
                />
              ) : null}
            </Card>
          ) : null}
          {auto.error ? <Notice message={auto.error} /> : null}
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
              const suggestion = suggestionFor(tx, bank.rules, bank.inbox, bank.transactions, allowed);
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
                  {suggestion ? (
                    <View style={styles.gap}>
                      <Text variant="caption" tone="primary">
                        {suggestion.reason.kind === 'rule'
                          ? m.suggestion.byRule(groupName(suggestion.groupId))
                          : m.suggestion.byHistory(groupName(suggestion.groupId), suggestion.reason.merchant)}
                      </Text>
                      <View style={styles.row}>
                        <Button
                          label={m.suggestion.share(groupName(suggestion.groupId))}
                          style={styles.flex}
                          onPress={() =>
                            router.push({
                              pathname: '/movimientos/compartir',
                              params: { tx: tx.id, group: suggestion.groupId },
                            })
                          }
                        />
                        <Button
                          label={m.suggestion.dismiss}
                          variant="ghost"
                          style={styles.flex}
                          onPress={() => void dismiss(tx.id)}
                        />
                      </View>
                    </View>
                  ) : null}
                  {!shared && !suggestion ? (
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
                        onPress={() => {
                          toggleHidden(tx.id);
                          // Ocultar se deshace desde el aviso; mostrar no necesita aviso.
                          if (!hidden)
                            toast({
                              message: m.inbox.hiddenToast,
                              action: { label: t.common.undo, onPress: () => toggleHidden(tx.id) },
                            });
                        }}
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
