import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { AnimatedLogo, Button, Card, ChipGroup, Notice, Screen, Text, TextField, useToast } from '@/components/ui';
import { formatCents, parseAmount } from '@/domain';
import { expenseErrorMessage, registerSettlement, voidSettlement } from '@/features/expenses/api';
import { useLedger } from '@/features/expenses/hooks';
import { formatDateEs, isoDate, maxSettlement, parseDateEs } from '@/features/expenses/rules';
import type { SettlementMethod } from '@/features/expenses/types';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, myMember, sortMembers } from '@/features/groups/rules';
import { LoadState } from '@/components/LoadState';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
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

const METHODS: SettlementMethod[] = ['bizum', 'transferencia', 'efectivo', 'tarjeta', 'otro'];

export default function Settle() {
  const params = useLocalSearchParams<{ id: string; from?: string; to?: string }>();
  const { session } = useAuth();
  const { data: group, loading: groupLoading, error: groupError, reload: reloadGroup } = useGroup(params.id);
  const { data, loading, error: ledgerError, reload } = useLedger(params.id);
  const [from, setFrom] = useState(params.from ?? '');
  const [to, setTo] = useState(params.to ?? '');
  const [typed, setAmount] = useState<string | null>(null);
  const [method, setMethod] = useState<SettlementMethod>('bizum');
  const [date, setDate] = useState(formatDateEs(isoDate()));
  const [note, setNote] = useState('');
  const [step, setStep] = useState<'form' | 'confirm' | 'done'>('form');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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
  // Clave del pago: nace al pulsar «Revisar» y se reutiliza si hay que reintentar (doble toque o mala
  // conexión), así el servidor devuelve el pago ya apuntado en vez de apuntarlo dos veces.
  const [clientKey, setClientKey] = useState('');

  // Cambiar cualquier dato obliga a revisar de nuevo (y a generar otra clave).
  function edit<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      if (step === 'confirm') setStep('form');
    };
  }

  const max = from && to ? maxSettlement(data.balances, from, to) : 0;
  // Mientras no se escriba otra cosa, se propone la deuda exacta: así no se apunta de más ni de menos.
  const amount = typed ?? (max > 0 ? (max / 100).toFixed(2).replace('.', ',') : '');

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
  if (!canWrite(me?.role) || group.archived_at) {
    return (
      <Screen>
        <Notice message={t.groups.detail.readOnly} />
      </Screen>
    );
  }

  const currency = group.currency;
  const members = sortMembers(activeMembers(group));
  const options = members.map((m) => ({ value: m.id, label: m.display_name }));
  const name = (mid: string) => members.find((m) => m.id === mid)?.display_name ?? '?';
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

  const meId = me?.id ?? null;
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
    try {
      const sid = await registerSettlement({
        groupId: group!.id,
        from,
        to,
        amountCents: cents!,
        method,
        settledOn: settledOn!,
        note: note.trim() || null,
        clientKey,
      });
      setSavedId(sid);
      track('settlement_recorded', { method, duration: analytics.stopTimer('settlement') });
      setStep('done');
    } catch (e) {
      // Se queda en «Confirmar» con la misma clave: reintentar nunca duplica el pago.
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
      router.back();
    } catch (e) {
      setNotice(expenseErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (step === 'done') {
    return (
      <Screen>
        <Stack.Screen options={{ title: s.title }} />
        {/* Al cuadrar, las dos mitades del símbolo se separan y vuelven a juntarse. */}
        <View style={styles.doneHero}>
          <AnimatedLogo size={72} />
          <Text variant="title" accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.center}>
            {s.done}
          </Text>
        </View>
        <Text style={styles.center}>
          {s.confirmBody(name(from), name(to), formatCents(cents ?? 0, currency), s.methods[method], date)}
        </Text>
        <Notice message={notice} />
        <Button label={t.common.back} onPress={() => router.back()} />
        <Button label={s.undo} variant="ghost" loading={busy} onPress={undo} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: s.title }} />
      <Text variant="title" accessibilityRole="header">
        {s.title}
      </Text>
      <Text tone="muted">{s.intro}</Text>

      <ChipGroup
        label={s.from}
        options={options}
        value={from}
        onChange={edit((v: string) => {
          setFrom(v);
          setAmount(null);
        })}
      />
      <ChipGroup
        label={s.to}
        options={options}
        value={to}
        onChange={edit((v: string) => {
          setTo(v);
          setAmount(null);
        })}
      />
      <TextField
        label={s.amount}
        value={amount}
        onChangeText={edit(setAmount)}
        keyboardType="decimal-pad"
        inputMode="decimal"
        hint={max > 0 ? s.max(formatCents(max, currency)) : undefined}
        error={error}
      />
      <ChipGroup
        label={s.method}
        options={METHODS.map((m) => ({ value: m, label: s.methods[m] }))}
        value={method}
        onChange={edit(setMethod)}
      />
      <TextField
        label={s.date}
        value={date}
        onChangeText={edit(setDate)}
        keyboardType="numbers-and-punctuation"
        error={date && !settledOn ? t.expenses.form.dateInvalid : null}
      />
      <TextField label={s.note} value={note} onChangeText={edit(setNote)} maxLength={300} />
      <Notice message={notice} />

      {showRail && (method === 'bizum' || method === 'transferencia') ? (
        <Card style={styles.gap}>
          {to === meId ? (
            <>
              <Text variant="bodyStrong">{s.rail.requestTitle}</Text>
              <Text variant="caption" tone="muted">
                {s.rail.requestBody}
              </Text>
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
            </>
          ) : (
            <>
              <Text variant="bodyStrong">{s.rail.title}</Text>
              <Text variant="caption" tone="muted">
                {s.rail.body(name(to))}
              </Text>
              <Text>{s.rail.amount(formatCents(cents ?? 0, currency))}</Text>
              <Text>{s.rail.concept(concept)}</Text>
              <View style={styles.row}>
                <Button
                  label={s.rail.copyAmount}
                  variant="ghost"
                  style={styles.flex}
                  onPress={() => void copy(amountForBank(cents ?? 0))}
                />
                <Button
                  label={s.rail.copyConcept}
                  variant="ghost"
                  style={styles.flex}
                  onPress={() => void copy(concept)}
                />
              </View>
            </>
          )}
        </Card>
      ) : null}

      {step === 'form' ? (
        <Button
          label={s.review}
          disabled={!ready}
          onPress={() => {
            setClientKey(Crypto.randomUUID());
            setNotice(null);
            setStep('confirm');
          }}
        />
      ) : (
        <Card style={styles.gap}>
          <Text variant="bodyStrong">{s.confirmTitle}</Text>
          <Text>{s.confirmBody(name(from), name(to), formatCents(cents ?? 0, currency), s.methods[method], date)}</Text>
          <View style={styles.row}>
            <Button label={s.back} variant="ghost" style={styles.flex} onPress={() => setStep('form')} />
            <Button label={s.confirm} style={styles.flex} loading={busy} disabled={busy} onPress={confirm} />
          </View>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  doneHero: { alignItems: 'center', gap: space.lg, paddingTop: space.xxl, paddingBottom: space.md },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
});
