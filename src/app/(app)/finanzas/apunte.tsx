import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormHead } from '@/components/FormHead';
import { GuestBanner } from '@/components/GuestBanner';
import { LoadState } from '@/components/LoadState';
import { Button, ChipGroup, Notice, Screen, Section, Text, TextField } from '@/components/ui';
import { centsToInput, formatCents, parseAmount } from '@/domain';
import { CATEGORY_IDS, categoryLabel } from '@/features/expenses/categories';
import { formatDateEs, isoDate, parseDateEs } from '@/features/expenses/rules';
import { suggestCategory } from '@/features/expenses/suggest';
import { useCategorySuggest } from '@/features/expenses/useCategorySuggest';
import { CURRENCIES } from '@/features/groups/kinds';
import { Segment } from '@/features/home/parts';
import {
  type EntryInput,
  removeEntry,
  removeFixed,
  saveEntry,
  saveFixed,
  saveOnce,
  stopFixed,
} from '@/features/personal/api';
import { currenciesOf, fixedDates, nextDate, occurrence } from '@/features/personal/rules';
import { type Entry, EVERY, type Every, type Fixed, type MoneyKind } from '@/features/personal/types';
import { useAct } from '@/features/personal/useAct';
import { usePersonal } from '@/features/personal/usePersonal';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { goBackOr } from '@/lib/upFrom';
import { useLeaveGuard } from '@/lib/useLeaveGuard';
import { fonts, radius, space } from '@/theme';

type Repeat = Every | 'nunca';
interface Params {
  id?: string;
  fijo?: string;
  dia?: string;
  tipo?: string;
  cada?: string;
  divisa?: string;
}

/** El día anterior: el último que cuenta de lo que se para. */
const dayBefore = (iso: string) => new Date(Date.parse(iso) - 86_400_000).toISOString().slice(0, 10);

/**
 * Un gasto o ingreso propio, suelto o que se repite. Sin parámetros, uno nuevo; `id` abre un apunte; `fijo` abre
 * lo que se repite, y con `dia`, esa vez en concreto.
 */
export default function PersonalEntry() {
  const params = useLocalSearchParams<Params & Record<string, string>>();
  const { isGuest } = useAuth();
  const { data, slices, error, waiting, reload } = usePersonal();
  const f = t.personal.form;

  if (isGuest)
    return (
      <Screen title={f.new} pinned>
        <Stack.Screen options={{ title: f.new }} />
        <Text tone="muted">{t.personal.guest}</Text>
        <GuestBanner />
      </Screen>
    );
  const entry = data?.entries.find((e) => e.id === params.id) ?? null;
  const fixed = data?.fixed.find((x) => x.id === (params.fijo ?? entry?.fixed_id)) ?? null;
  const missing = Boolean(data && ((params.id && !entry) || (params.fijo && !fixed)));
  if (!data || missing || (waiting && !params.id && !params.fijo))
    return (
      <>
        <Stack.Screen options={{ title: f.edit }} />
        <LoadState
          loading={!error && !missing}
          error={missing ? f.gone : error}
          onRetry={missing ? undefined : () => void reload()}
          backTo="/finanzas"
        />
      </>
    );
  // La dirección la puede escribir cualquiera: un día que no toca se ignora.
  const day = fixed && params.dia && fixedDates(fixed, params.dia, params.dia).length ? params.dia : null;
  return (
    <Form
      key={`${params.id}:${params.fijo}:${day}`}
      entry={entry}
      fixed={fixed}
      day={day}
      start={{
        kind: params.tipo === 'ingreso' ? 'ingreso' : 'gasto',
        repeat: EVERY.find((e) => e === params.cada) ?? 'nunca',
        currency: CURRENCIES.find((c) => c === params.divisa) ?? currenciesOf(data, slices)[0],
      }}
      reload={reload}
    />
  );
}

function Form({
  entry,
  fixed,
  day,
  start,
  reload,
}: {
  entry: Entry | null;
  fixed: Fixed | null;
  day: string | null;
  start: { kind: MoneyKind; repeat: Repeat; currency: string };
  reload: () => Promise<unknown>;
}) {
  const f = t.personal.form;
  const today = isoDate();
  const suggest = useCategorySuggest();
  const old = entry ?? fixed;
  // La fecha que se enseña: la del apunte, la de esa vez o la próxima.
  const shown = entry?.on_date ?? day ?? (fixed ? (nextDate(fixed, today) ?? fixed.anchor_on) : today);
  const [scope, setScope] = useState<'once' | 'onwards'>(day && !entry ? 'once' : 'onwards');
  const once = Boolean(entry) || (Boolean(day) && scope === 'once');
  const [kind, setKind] = useState<MoneyKind>(old?.kind ?? start.kind);
  const [amount, setAmount] = useState(old ? centsToInput(old.amount_cents) : '');
  const [concept, setConcept] = useState(old?.concept ?? '');
  const [category, setCategory] = useState<string | null>(old?.category ?? null);
  const [repeat, setRepeat] = useState<Repeat>(entry ? 'nunca' : (fixed?.every ?? start.repeat));
  const [date, setDate] = useState(formatDateEs(shown));
  const [currency, setCurrency] = useState(old?.currency ?? start.currency);
  const [allCurrencies, setAllCurrencies] = useState(false);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const { act, busy, error } = useAct(reload);

  const now = JSON.stringify([kind, amount, concept, category, repeat, date, currency]);
  const [first] = useState(now);
  const { ask, leave } = useLeaveGuard(now !== first && !busy);
  const back = () => leave(() => goBackOr('/finanzas'));

  const cents = parseAmount(amount);
  // Cero solo dice algo en una vez de un fijo: esa vez no hubo.
  const min = fixed && once ? 0 : 1;
  const goodAmount = cents !== null && cents >= min;
  const iso = parseDateEs(date, undefined, { allowFuture: true });
  const guess = !category && suggest.enabled && !old ? suggestCategory(concept, suggest.memory)?.category : null;
  const cat = kind === 'gasto' ? (category ?? guess ?? 'otros') : null;
  const left = [goodAmount, Boolean(concept.trim()), Boolean(iso)].filter((x) => !x).length / 3;

  const input = (value: number): EntryInput => ({
    kind,
    concept: concept.trim(),
    cents: value,
    currency,
    category: cat,
    date: iso!,
  });

  async function save() {
    setTried(true);
    if (!goodAmount || !concept.trim() || !iso) return;
    const x = input(cents!);
    const repeats = !once && repeat !== 'nunca' ? repeat : null;
    const run = (key: string): Promise<unknown> => {
      if (entry) return saveEntry(x, entry.id, key);
      if (fixed && once) return saveOnce(x, fixed.id, day!);
      if (!repeats) return saveEntry(x, null, key);
      if (!fixed) return saveFixed(x, repeats, x.date, null, key);
      // Si no se ha tocado la fecha, sigue contando desde el mismo día de siempre: un 31 sigue siendo 31.
      const anchor = x.date === shown && repeats === fixed.every ? fixed.anchor_on : x.date;
      return saveFixed({ ...x, date: anchor }, repeats, day ?? today, fixed.id, key);
    };
    const ok = await act([x, repeats, scope, entry?.id, fixed?.id, day], run, { message: old ? f.changed : f.saved });
    if (!ok) return;
    if (cat && category) void suggest.learn(x.concept, cat);
    back();
  }

  // Reciben lo que tocan: el compilador de React lee al pintar las propiedades que usa un cierre, y en uno nuevo no hay.
  async function noShow(of: Fixed, on: string) {
    const x = { ...input(0), concept: of.concept, date: on };
    if (await act([x, on], () => saveOnce(x, of.id, on), { message: f.changed })) back();
  }

  async function remove(e: Entry) {
    const x = { kind: e.kind, concept: e.concept, cents: e.amount_cents, currency: e.currency, category: e.category };
    const undo = () =>
      e.fixed_id
        ? saveOnce({ ...x, date: e.on_date }, e.fixed_id, e.fixed_on!)
        : saveEntry({ ...x, date: e.on_date }, null, e.id);
    const message = e.fixed_id ? f.changed : f.removed;
    if (await act(['borrar', e.id], () => removeEntry(e.id), { message, undo })) back();
  }

  async function stop({ id, ends_on }: Fixed) {
    const until = dayBefore(day ?? today);
    const undo = () => stopFixed(id, ends_on);
    if (await act(['parar', id, until], () => stopFixed(id, until), { message: f.stopped, undo })) back();
  }

  async function wipe(id: string) {
    if (await act(['quitar', id], () => removeFixed(id), { message: f.removed })) back();
  }

  const title = !old ? f.new : fixed && !entry ? f.editFixed : f.edit;
  const after = iso && !once && repeat !== 'nunca' ? occurrence(iso, repeat, 1) : null;
  return (
    <Screen
      title={title}
      dock={
        ask ?? (
          <View style={styles.dock}>
            <Notice message={error} />
            <Button label={f.save} loading={busy} onPress={() => void save()} />
          </View>
        )
      }>
      <Stack.Screen options={{ title }} />
      <FormHead title={title} body={old ? undefined : f.private} left={left} />

      {day && !entry ? (
        <View style={styles.gap}>
          <Segment
            label={f.scope}
            value={scope}
            onChange={setScope}
            options={[
              { value: 'once', label: f.once },
              { value: 'onwards', label: f.onwards },
            ]}
          />
          {scope === 'onwards' ? (
            <Text variant="caption" tone="muted">
              {f.onwardsHint}
            </Text>
          ) : null}
        </View>
      ) : null}

      {fixed && once ? null : (
        <Segment
          label={f.kind}
          value={kind}
          onChange={setKind}
          options={(['gasto', 'ingreso'] as const).map((k) => ({ value: k, label: f.kinds[k] }))}
        />
      )}

      <View>
        <TextField
          label={f.amount}
          hideLabel
          placeholder={centsToInput(0)}
          keyboardType="decimal-pad"
          inputMode="decimal"
          value={amount}
          onChangeText={setAmount}
          autoFocus={!old}
          error={tried && !goodAmount ? f.amountInvalid : null}
          style={[styles.bare, styles.amount]}
          accessory={
            <Text style={styles.symbol} tone="muted" aria-hidden>
              {formatCents(0, currency).replace(/[\d.,\s]/g, '')}
            </Text>
          }
        />
        <TextField
          label={f.concept}
          hideLabel
          placeholder={f.conceptPlaceholder[kind]}
          value={concept}
          onChangeText={setConcept}
          maxLength={60}
          error={tried && !concept.trim() ? f.conceptInvalid : null}
          style={[styles.bare, styles.concept]}
        />
      </View>

      {once ? null : (
        <ChipGroup
          label={f.repeat}
          value={repeat}
          onChange={setRepeat}
          options={[
            // Lo que ya se repite se para con su botón: así queda claro qué pasa con lo anterior.
            ...(fixed ? [] : [{ value: 'nunca' as Repeat, label: f.never }]),
            ...EVERY.map((e) => ({ value: e as Repeat, label: t.personal.every[e] })),
          ]}
        />
      )}
      <TextField
        label={once || repeat === 'nunca' ? f.date : fixed ? f.nextDate : f.firstDate}
        placeholder={f.datePlaceholder}
        value={date}
        onChangeText={setDate}
        error={tried && !iso ? f.dateInvalid : null}
        hint={after ? f.repeats(t.personal.every[repeat as Every], formatDateEs(after)) : undefined}
      />
      {kind === 'gasto' ? (
        <ChipGroup
          label={f.category}
          options={CATEGORY_IDS.map((c) => ({ value: c as string, label: categoryLabel(c) }))}
          value={cat!}
          onChange={setCategory}
        />
      ) : null}
      {old ? null : allCurrencies ? (
        <ChipGroup
          label={t.personal.currency}
          options={CURRENCIES.map((c) => ({ value: c as string, label: c }))}
          value={currency}
          onChange={setCurrency}
        />
      ) : (
        <Button label={f.otherCurrency} variant="ghost" style={styles.start} onPress={() => setAllCurrencies(true)} />
      )}

      {old ? (
        <Section inset>
          {fixed && day && once && !entry ? (
            <Button label={f.noShow} variant="secondary" disabled={busy} onPress={() => void noShow(fixed, day)} />
          ) : null}
          {entry ? (
            <Button
              label={entry.fixed_id ? f.usual : f.remove}
              variant="secondary"
              disabled={busy}
              onPress={() => void remove(entry)}
            />
          ) : null}
          {fixed && !once ? (
            <>
              {fixed.ends_on ? null : (
                <Button label={f.stop} variant="secondary" disabled={busy} onPress={() => void stop(fixed)} />
              )}
              {asking ? (
                <>
                  <Text accessibilityLiveRegion="polite">{f.wipeAsk}</Text>
                  <Button label={f.wipe} variant="danger" loading={busy} onPress={() => void wipe(fixed.id)} />
                  <Button label={t.personal.cancel} variant="ghost" onPress={() => setAsking(false)} />
                </>
              ) : (
                <Button label={f.wipe} variant="ghost" disabled={busy} onPress={() => setAsking(true)} />
              )}
            </>
          ) : null}
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dock: { gap: space.sm },
  gap: { gap: space.sm },
  start: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  bare: {
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    borderRadius: 0,
    paddingHorizontal: 0,
    backgroundColor: 'transparent',
  },
  amount: {
    fontFamily: fonts.semibold,
    fontSize: 64,
    lineHeight: 72,
    minHeight: 76,
    letterSpacing: -2.6,
    fontVariant: ['tabular-nums'],
    paddingRight: radius.panel * 2,
  },
  symbol: { fontFamily: fonts.semibold, fontSize: 36, lineHeight: 44 },
  concept: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6, minHeight: 44 },
});
