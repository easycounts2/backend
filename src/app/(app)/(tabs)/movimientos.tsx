import { router } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DemoBanner } from '@/components/DemoBanner';
import { BrandIcon } from '@/components/BrandIcon';
import { CircleFace, LivingCircle, SplitCircle, useCircleSize } from '@/components/brand';
import { Button, Card, ListRow, Notice, Rule, Screen, Section, ScreenSkeleton, Text, useToast } from '@/components/ui';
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
import { useLiveBank } from '@/features/bank/live';
import { ResumeBank } from '@/features/bank/ResumeBank';
import { sameCurrency } from '@/features/bank/share';
import { updateInbox } from '@/features/bank/store';
import { formatDateEs } from '@/features/expenses/rules';
import { useGroups } from '@/features/groups/hooks';
import { canWrite, myMember } from '@/features/groups/rules';
import { locale, t } from '@/i18n';
import { useMoney } from '@/lib/discreet';
import { brand, space, touchTarget, useTheme } from '@/theme';

/** Bandeja privada de movimientos: banco de demostración o, si está encendido en el servidor, el de verdad. */
export default function Movements() {
  const bank = useBank();
  const live = useLiveBank();
  const money = useMoney();
  const { colors } = useTheme();
  const size = Math.min(useCircleSize(420), 320);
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
        <ScreenSkeleton />
      </Screen>
    );
  }

  const c = bank.connection;
  const status = connectionStatus(c);

  if (!c) {
    return (
      <Screen key="intro">
        <Text variant="display" accessibilityRole="header">
          {m.intro.title}
        </Text>
        <Notice tone="info" message={notice} />
        {live ? <ResumeBank onDone={setNotice} /> : null}
        {/* Arriba, lo tuyo. Abajo, solo el contorno: lo que ve el grupo mientras no compartas nada. */}
        <View style={styles.circle}>
          <LivingCircle
            size={size}
            open={0.4}
            veiled
            unveil={{ label: m.intro.groupSees, onPress: () => router.push('/movimientos/conectar') }}
            top={{
              label: `${m.intro.onlyYou}. ${m.title}`,
              children: <CircleFace size={size} height={size / 2} side="top" label={m.intro.onlyYou} word={m.title} />,
            }}
            bottom={{ label: '', children: null }}
          />
        </View>
        <Text>{m.intro.body}</Text>
        {live ? <Button label={m.intro.connect} onPress={() => router.push('/movimientos/banco')} /> : null}
        <Button
          label={m.intro.tryDemo}
          variant={live ? 'ghost' : 'primary'}
          onPress={() => router.push('/movimientos/conectar')}
        />
        <View>
          {m.intro.points.map((p) => (
            <Fragment key={p}>
              <Rule />
              <Text style={styles.point}>{p}</Text>
            </Fragment>
          ))}
          <Rule />
        </View>
        {live ? null : (
          <>
            <Text variant="caption" tone="muted">
              {m.intro.realNotYet}
            </Text>
            <BankWaitlist />
          </>
        )}
      </Screen>
    );
  }

  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? '—';
  const items = visibleInbox(bank.transactions, bank.inbox, showHidden);
  const hiddenCount = bank.transactions.filter((x) => bank.inbox.hidden.includes(x.id)).length;
  const allowed = groups.filter((g) => !g.archived_at && canWrite(myMember(g, bank.userId)?.role));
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
    try {
      setNotice((await bank.disconnect()) ? m.status.disconnected : m.status.disconnectedUnsure);
    } catch {
      setNotice(m.status.disconnectFailed);
    }
    setConfirmOff(false);
  }

  return (
    <Screen key="bandeja">
      <Text variant="display" accessibilityRole="header">
        {m.title}
      </Text>
      {c.mode === 'demo' ? <DemoBanner /> : null}
      <Notice tone="info" message={notice} />
      {status === 'expiring' ? <Notice tone="info" message={m.status.expiring(daysLeft(c))} /> : null}
      {status === 'expired' ? <Notice message={m.status.expired} /> : null}
      {status === 'error' ? (
        <Notice
          message={c.lastError === 'semana' || c.lastError === 'sin_pase' ? m.live.errors[c.lastError] : m.status.error}
        />
      ) : null}
      {status === 'expiring' || status === 'expired' ? (
        <Button
          label={m.status.renew}
          onPress={() => router.push(c.mode === 'live' ? '/movimientos/banco' : '/movimientos/conectar')}
        />
      ) : null}

      {status !== 'expired' ? (
        <>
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
          <Section label={m.inbox.title}>
            <Text variant="caption" tone="muted" style={styles.hint}>
              {m.inbox.hint}
            </Text>
            {items.length === 0 ? <Text tone="muted">{m.inbox.empty}</Text> : null}
            {items.map((tx) => {
              const shared = bank.inbox.shared[tx.id];
              const hidden = bank.inbox.hidden.includes(tx.id);
              const shareable = isShareable(tx) && !shared && !hidden;
              const suggestion = suggestionFor(
                tx,
                bank.rules,
                bank.inbox,
                bank.transactions,
                allowed.filter((g) => sameCurrency(tx, g)).map((g) => g.id),
              );
              const concept = previewForGroup(tx).description;
              const line = shared
                ? m.inbox.sharedWith(groupName(shared.groupId))
                : !isShareable(tx)
                  ? m.inbox.income
                  : hidden
                    ? m.inbox.hidden
                    : suggestion
                      ? suggestion.reason.kind === 'rule'
                        ? m.suggestion.byRule(groupName(suggestion.groupId))
                        : m.suggestion.byHistory(groupName(suggestion.groupId), suggestion.reason.merchant)
                      : m.inbox.onlyYou;
              const share = () =>
                router.push({
                  pathname: '/movimientos/compartir',
                  params: suggestion ? { tx: tx.id, group: suggestion.groupId } : { tx: tx.id },
                });
              return (
                <View key={tx.id}>
                  <Rule />
                  <View style={styles.row}>
                    <Pressable
                      accessibilityRole={shareable ? 'button' : undefined}
                      accessibilityLabel={[shareable ? m.inbox.share : null, concept, formatDateEs(tx.date), line]
                        .filter(Boolean)
                        .join('. ')}
                      disabled={!shareable}
                      onPress={share}
                      style={({ pressed }) => [styles.main, { opacity: pressed ? 0.6 : 1 }]}>
                      <ShareMark shared={!!shared} />
                      <View style={styles.flex}>
                        <Text variant="bodyStrong" numberOfLines={1}>
                          {concept}
                        </Text>
                        <Text variant="caption" tone={suggestion ? 'default' : 'muted'}>
                          {`${formatDateEs(tx.date).slice(0, 5)} · ${line}`}
                        </Text>
                      </View>
                      <Text variant="amount">
                        {`${tx.amountCents > 0 ? '+' : ''}${money(tx.amountCents, tx.currency)}`}
                      </Text>
                    </Pressable>
                    {!shared && !suggestion ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${hidden ? m.inbox.unhide : m.inbox.hide}: ${concept}`}
                        onPress={() => {
                          toggleHidden(tx.id);
                          // Ocultar se deshace desde el aviso; mostrar no necesita aviso.
                          if (!hidden)
                            toast({
                              message: m.inbox.hiddenToast,
                              action: { label: t.common.undo, onPress: () => toggleHidden(tx.id) },
                            });
                        }}
                        style={({ pressed }) => [styles.icon, { opacity: pressed ? 0.4 : 1 }]}>
                        <BrandIcon name="ver" color={colors.textMuted} size={20} />
                      </Pressable>
                    ) : null}
                  </View>
                  {suggestion ? (
                    <View style={styles.suggest}>
                      <Button
                        label={m.suggestion.share(groupName(suggestion.groupId))}
                        style={styles.flex}
                        onPress={share}
                      />
                      <Button label={m.suggestion.dismiss} variant="ghost" onPress={() => void dismiss(tx.id)} />
                    </View>
                  ) : null}
                </View>
              );
            })}
            <Rule />
            {hiddenCount > 0 ? (
              <Button
                label={showHidden ? m.inbox.hideHidden : m.inbox.showHidden(hiddenCount)}
                variant="ghost"
                onPress={() => setShowHidden((v) => !v)}
              />
            ) : null}
          </Section>
        </>
      ) : null}

      <Section label={m.status.connected(c.institutionName)}>
        {status !== 'expired' ? (
          <>
            <ListRow
              icon="acuerdo"
              label={m.shareRules.open}
              hint={m.shareRules.openHint(bank.rules.length)}
              onPress={() => router.push('/movimientos/reglas')}
            />
            <Rule />
          </>
        ) : null}
        {status === 'expiring' || status === 'expired' ? null : (
          <>
            <ListRow
              icon="recurrente"
              label={m.status.sync}
              hint={
                bank.syncing
                  ? t.common.loading
                  : [
                      m.status.accounts(c.selectedAccountIds.length),
                      c.lastSyncAt
                        ? m.status.lastSync(
                            new Date(c.lastSyncAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }),
                          )
                        : m.status.neverSynced,
                    ].join(' · ')
              }
              disabled={bank.syncing}
              onPress={bank.sync}
            />
            <Rule />
          </>
        )}
        {confirmOff ? (
          <View style={styles.confirm}>
            <Text variant="heading">{m.status.disconnectTitle}</Text>
            <Text>{m.status.disconnectBody}</Text>
            <View style={styles.buttons}>
              <Button
                label={t.expenses.detail.cancel}
                variant="secondary"
                style={styles.flex}
                onPress={() => setConfirmOff(false)}
              />
              <Button label={m.status.disconnectConfirm} variant="danger" style={styles.flex} onPress={disconnect} />
            </View>
          </View>
        ) : (
          <ListRow icon="banco" label={m.status.disconnect} onPress={() => setConfirmOff(true)} />
        )}
      </Section>
    </Screen>
  );
}

/** Medio círculo = solo tuyo. Entero = el grupo también lo ve. */
function ShareMark({ shared }: { shared: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.mark}>
      <SplitCircle size={32} bottom={shared ? brand.alba : colors.border} />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { marginHorizontal: -space.sm, alignItems: 'center' },
  point: { paddingVertical: space.md },
  hint: { paddingVertical: space.md },
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center' },
  main: {
    flex: 1,
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'center',
    minHeight: 72,
    paddingVertical: space.sm,
  },
  mark: { width: 40 },
  icon: { width: touchTarget, height: touchTarget, alignItems: 'flex-end', justifyContent: 'center' },
  suggest: { flexDirection: 'row', gap: space.sm, paddingBottom: space.md, paddingLeft: 52 },
  confirm: { gap: space.md, paddingVertical: space.lg },
  buttons: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
});
