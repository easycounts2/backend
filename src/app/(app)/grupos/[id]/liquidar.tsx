import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { GuestBanner } from '@/components/GuestBanner';
import { useMarkSize } from '@/components/brand';
import { Button, ChipGroup, ListRow, Notice, Rule, Screen, Section, Text, TextField, useToast } from '@/components/ui';
import { centsToInput, type CurrencyCode, formatCents, parseAmount } from '@/domain';
import { expenseErrorMessage, getBalances, registerSettlement, voidSettlement } from '@/features/expenses/api';
import { useLedger } from '@/features/expenses/hooks';
import { formatDateEs, isoDate, maxSettlement, parseDateEs, suggestedTransfers } from '@/features/expenses/rules';
import type { SettlementMethod } from '@/features/expenses/types';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, myMember, sortMembers } from '@/features/groups/rules';
import { PayMark } from '@/features/ledger/PayMark';
import { LoadState } from '@/components/LoadState';
import { closingCount } from '@/features/stats/year';
import { useNoMessages } from '@/features/safety/api';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { type Attempt, attemptFor } from '@/lib/attempt';
import { useAuth } from '@/lib/auth';
import {
  amountForBank,
  formatIban,
  formatPhone,
  getPayout,
  isValidIban,
  normalizeIban,
  normalizePhone,
  paymentConcept,
  setPayout,
} from '@/features/settle/payout';
import { space } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

const METHODS: SettlementMethod[] = ['bizum', 'transferencia', 'efectivo', 'tarjeta', 'otro'];

export default function Settle() {
  const size = Math.min(useMarkSize(420), 340);
  const params = useLocalSearchParams<{ id: string; from?: string; to?: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading: groupLoading, error: groupError, reload: reloadGroup } = useGroup(params.id);
  const { data, loading, error: ledgerError, reload } = useLedger(params.id);
  const [pickedFrom, setFrom] = useState<string | null>(params.from ?? null);
  const [pickedTo, setTo] = useState<string | null>(params.to ?? null);
  const [details, setDetails] = useState(false);
  const [typed, setAmount] = useState<string | null>(null);
  const [method, setMethod] = useState<SettlementMethod>('bizum');
  const [date, setDate] = useState(formatDateEs(isoDate()));
  const [note, setNote] = useState('');
  const { on: quiet } = useNoMessages(params.id);
  const [step, setStep] = useState<'form' | 'confirm' | 'done'>('form');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Gastos del mes si, tras el pago, nadie del grupo debe nada. null: no se dice nada. */
  const [closing, setClosing] = useState<number | null>(null);

  const [phone, setPhone] = useState('');
  const [iban, setIban] = useState('');
  const toast = useToast();
  useEffect(() => {
    void getPayout().then((p) => {
      setPhone(p.bizumPhone ? formatPhone(p.bizumPhone) : '');
      setIban(p.iban ? formatIban(p.iban) : '');
    });
  }, []);

  // Liquidación en menos de 60 s (objetivo 4.11): se cronometra desde que se abre la pantalla.
  useEffect(() => {
    analytics.startTimer('settlement');
  }, []);
  // Clave del pago: depende de su contenido, no de cuántas veces se revise. Con un doble toque, un reintento o
  // «Corregir» y volver a confirmar tras perder la respuesta, el servidor devuelve el pago ya apuntado.
  const attempt = useRef<Attempt | null>(null);
  // ¿El pago saldó toda la deuda entre esas dos personas? Solo entonces se dice «al día».
  const [cleared, setCleared] = useState(false);

  // Cambiar cualquier dato obliga a revisar de nuevo (y entonces es otro pago, con otra clave).
  function edit<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      if (step === 'confirm') setStep('form');
    };
  }

  // Sin elegir a nadie se propone tu pago pendiente (o el primero del grupo): solo queda revisarlo.
  const meId = group ? (myMember(group, session?.user.id ?? null)?.id ?? null) : null;
  const transfers = suggestedTransfers(data.balances);
  const proposal = transfers.find((x) => x.from === meId || x.to === meId) ?? transfers[0];
  const from = pickedFrom ?? proposal?.from ?? '';
  const to = pickedTo ?? proposal?.to ?? '';

  const max = from && to ? maxSettlement(data.balances, from, to) : 0;
  // Mientras no se escriba otra cosa, se propone la deuda exacta: así no se apunta de más ni de menos.
  const amount = typed ?? (max > 0 ? centsToInput(max) : '');

  if (!group || (loading && data.balances.length === 0)) {
    return (
      <LoadState
        loading={groupLoading || loading}
        error={groupError ?? ledgerError}
        onRetry={() => {
          void reloadGroup();
          void reload();
        }}
      />
    );
  }

  const s = t.expenses.settle;
  const me = myMember(group, session?.user.id ?? null);
  if (!canWrite(me?.role, isGuest) || group.archived_at) {
    return <Screen>{isGuest ? <GuestBanner /> : <Notice message={t.groups.detail.readOnly} />}</Screen>;
  }

  const currency = group.currency;
  const members = sortMembers(activeMembers(group));
  // Quien ya salió sigue en las cuentas mientras deba o le deban: tiene que poder saldarse, y con su nombre.
  const open = new Set(data.balances.filter((b) => b.net_cents !== 0).map((b) => b.member_id));
  const gone = group.members.filter((m) => m.left_at && open.has(m.id));
  const options = [...members, ...gone].map((m) => ({ value: m.id, label: m.display_name }));
  const name = (mid: string) => group.members.find((m) => m.id === mid)?.display_name ?? '?';
  const cents = parseAmount(amount);
  const settledOn = parseDateEs(date);
  const error =
    from && to && from === to
      ? s.errors.same
      : from && to && max === 0
        ? s.nothingToSettle
        : amount && (cents === null || cents <= 0)
          ? s.errors.amount
          : cents !== null && cents > max && max > 0
            ? s.errors.tooMuch(formatCents(max, currency))
            : null;
  const ready = Boolean(from && to && cents && cents > 0 && !error && settledOn);

  const concept = paymentConcept(group.name);
  const phoneOk = !phone.trim() || normalizePhone(phone) !== null;
  const ibanOk = !iban.trim() || isValidIban(iban);
  const showRail = Boolean(from && to && from !== to && cents && cents > 0 && !error);

  async function copy(text: string) {
    await Clipboard.setStringAsync(text);
    toast({ message: s.rail.copied });
  }

  async function sendRequest() {
    const bizum = phone.trim() ? normalizePhone(phone) : null;
    const account = iban.trim() ? normalizeIban(iban) : null;
    await setPayout({ bizumPhone: bizum, iban: account });
    await Share.share({
      message: s.rail.message(
        name(from),
        formatCents(cents ?? 0, currency),
        group!.name,
        concept,
        bizum ? formatPhone(bizum) : null,
        account ? formatIban(account) : null,
      ),
    });
  }

  async function confirm() {
    setBusy(true);
    setNotice(null);
    const payment = {
      groupId: group!.id,
      from,
      to,
      amountCents: cents!,
      method,
      settledOn: settledOn!,
      note: quiet ? null : note.trim() || null,
    };
    attempt.current = attemptFor(attempt.current, payment, () => Crypto.randomUUID());
    try {
      const sid = await registerSettlement({ ...payment, clientKey: attempt.current.key });
      setSavedId(sid);
      setCleared(cents === max);
      track('settlement_recorded', { method, duration: analytics.stopTimer('settlement') });
      setStep('done');
      // Un dato real del grupo, no un premio. En coparentalidad basta con «al día». Si no se puede leer, se calla.
      if (cents === max && group!.kind !== 'coparentalidad')
        void getBalances(group!.id)
          .then((b) => setClosing(closingCount(data.expenses, b, isoDate())))
          .catch(() => undefined);
    } catch (e) {
      // Reintentar nunca duplica el pago, ni aquí ni volviendo atrás.
      setNotice(expenseErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!savedId) return;
    setBusy(true);
    try {
      await voidSettlement(savedId);
      goBackOr(`/grupos/${params.id}`);
    } catch (e) {
      setNotice(expenseErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const person = (mid: string) => (mid === meId ? t.groups.you : name(mid));
  const pair = Boolean(from && to && from !== to);
  const circle = pair ? (
    <View style={styles.circle}>
      <PayMark
        size={size}
        flight={{ id: `pay:${params.id}`, back: `group:${params.id}` }}
        from={name(from)}
        to={name(to)}
        cents={error ? 0 : (cents ?? 0)}
        currency={currency as CurrencyCode}
        stage={step === 'done' ? (cleared ? 'cleared' : 'partial') : step === 'confirm' ? 'review' : 'draft'}
      />
    </View>
  ) : null;
  const summary = s.confirmBody(name(from), name(to), formatCents(cents ?? 0, currency), s.methods[method], date);

  const actions =
    step === 'done' ? (
      <View style={styles.row}>
        <Button label={s.undo} variant="secondary" style={styles.flex} loading={busy} onPress={undo} />
        <Button label={s.close} style={styles.main} onPress={() => goBackOr(`/grupos/${params.id}`)} />
      </View>
    ) : step === 'confirm' ? (
      <View style={styles.row}>
        <Button label={s.back} variant="secondary" style={styles.flex} onPress={() => setStep('form')} />
        <Button label={s.confirm} style={styles.main} loading={busy} disabled={busy} onPress={confirm} />
      </View>
    ) : (
      <Button
        label={s.review}
        disabled={!ready}
        onPress={() => {
          setNotice(null);
          setStep('confirm');
        }}
      />
    );

  return (
    <Screen title={s.title} dock={actions}>
      <Stack.Screen options={{ title: s.title }} />
      <Text variant="display" accessibilityRole="header" accessibilityLiveRegion="polite">
        {step === 'done' ? s.done : step === 'confirm' ? s.confirmTitle : s.title}
      </Text>
      {circle}
      <Notice message={notice} />

      {step !== 'form' ? (
        <>
          <Text style={styles.center}>{summary}</Text>
          {step === 'done' && closing ? (
            <View accessibilityLiveRegion="polite">
              <Text variant="bodyStrong" style={styles.center}>
                {s.closing(closing, t.planning.months[Number(isoDate().slice(5, 7)) - 1])}
              </Text>
              <Text variant="caption" tone="muted" style={styles.center}>
                {s.closingNone}
              </Text>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <TextField
            label={s.amount}
            value={amount}
            onChangeText={edit(setAmount)}
            keyboardType="decimal-pad"
            inputMode="decimal"
            hint={max > 0 ? (cents === max ? s.suggested : s.max(formatCents(max, currency))) : undefined}
            error={error}
          />
          <ChipGroup
            label={s.method}
            options={METHODS.map((m) => ({ value: m, label: s.methods[m] }))}
            value={method}
            onChange={edit(setMethod)}
          />

          {showRail && (method === 'bizum' || method === 'transferencia') ? (
            to === meId ? (
              <Section label={s.rail.requestTitle}>
                <View style={styles.block}>
                  <Text tone="muted">{s.rail.requestBody}</Text>
                  <TextField
                    label={s.rail.phone}
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    error={phoneOk ? null : s.rail.invalidPhone}
                  />
                  <TextField
                    label={s.rail.iban}
                    value={iban}
                    onChangeText={setIban}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    error={ibanOk ? null : s.rail.invalidIban}
                  />
                  <Button
                    label={s.rail.send}
                    variant="secondary"
                    disabled={!phoneOk || !ibanOk}
                    onPress={() => void sendRequest()}
                  />
                </View>
              </Section>
            ) : (
              <Section label={s.rail.title}>
                <Text tone="muted" style={styles.block}>
                  {s.rail.body(name(to))}
                </Text>
                <Rule />
                <ListRow
                  label={s.rail.copyAmount}
                  hint={formatCents(cents ?? 0, currency)}
                  onPress={() => void copy(amountForBank(cents ?? 0))}
                />
                <Rule />
                <ListRow label={s.rail.copyConcept} hint={concept} onPress={() => void copy(concept)} />
                <Rule />
              </Section>
            )
          ) : null}

          {details || !pair ? (
            <Section label={s.details}>
              <View style={styles.block}>
                <ChipGroup
                  label={s.from}
                  options={options.map((o) => ({ ...o, label: person(o.value) }))}
                  value={from}
                  onChange={edit((v: string) => {
                    setFrom(v);
                    setTo(to);
                    setAmount(null);
                  })}
                />
                <ChipGroup
                  label={s.to}
                  options={options.map((o) => ({ ...o, label: person(o.value) }))}
                  value={to}
                  onChange={edit((v: string) => {
                    setTo(v);
                    setFrom(from);
                    setAmount(null);
                  })}
                />
                <TextField
                  label={s.date}
                  value={date}
                  onChangeText={edit(setDate)}
                  keyboardType="numbers-and-punctuation"
                  error={date && !settledOn ? t.expenses.form.dateInvalid : null}
                />
                {quiet ? null : <TextField label={s.note} value={note} onChangeText={edit(setNote)} maxLength={300} />}
              </View>
            </Section>
          ) : (
            <Button label={s.details} variant="ghost" onPress={() => setDetails(true)} />
          )}
          <Text variant="caption" tone="muted">
            {s.intro}
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  circle: { marginHorizontal: -space.sm, alignItems: 'center' },
  block: { gap: space.lg, paddingVertical: space.lg },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
  main: { flex: 1.6 },
});
