import { router } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { type ReactNode, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BarFill, Button, ListRow, Notice, Rule, Section, SkeletonList, Text, TextField } from '@/components/ui';
import { centsToInput, parseAmount } from '@/domain';
import { calendarHref } from '@/features/calendar/link';
import { missingMembers, type RulesAgreement } from '@/features/expenses/agreement';
import { awaitingMe } from '@/features/expenses/bulk';
import { expenseErrorMessage } from '@/features/expenses/api';
import { categoryLabel } from '@/features/expenses/categories';
import { formatBasisPoints } from '@/features/expenses/draft';
import type { Ledger } from '@/features/expenses/hooks';
import type { Group, GroupKind, Member } from '@/features/groups/types';
import { percentText, t } from '@/i18n';
import { type Attempt, attemptFor } from '@/lib/attempt';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { radius, space, useTheme } from '@/theme';

import { archiveGoal, type Goal, putAside, saveGoal } from './goals';
import { byCategory, byChild, byDay, goalPercent, inPeriod, monthReceipts, type Receipt } from './month';
import { ExpenseLine, Line } from './parts';
import { type PanelKey, type TabKey, templateOf } from './template';
import type { Extras } from './useExtras';
import { dayWords, monthName, myTransfers, whole } from './words';

export interface PanelProps {
  group: Group;
  ledger: Ledger;
  extras: Extras;
  loading: boolean;
  agreement: RulesAgreement | null;
  members: Member[];
  me: Member | null;
  /** Puede apuntar y cambiar cosas aquí. */
  writer: boolean;
  month: string;
  today: string;
  reload: () => Promise<void>;
}

type Place =
  | 'ajustes'
  | 'reglas'
  | 'acuerdo'
  | 'preaprobaciones'
  | 'presupuesto'
  | 'estadisticas'
  | 'gastos'
  | 'saldos'
  | 'liquidar'
  | 'recurrentes';

function useGo(id: string) {
  return (to: Place) => () => router.push({ pathname: `/grupos/[id]/${to}`, params: { id } });
}

/** Titular de cada parte: qué es y para qué sirve. Los recibos llevan el suyo, con cifras (`receiptsHead`). */
export function panelHead(
  part: 'agreement' | PanelKey,
  month: string,
  two: boolean,
  kind: GroupKind,
): { head: string; intro: string } {
  const h = t.home;
  if (part === 'days' && kind === 'amigos') return h.outings;
  if (part === 'review')
    return { head: h.review.head(monthName(month)), intro: two ? h.review.intro : h.review.introMany };
  return { head: h[part].head, intro: h[part].intro };
}

export function Panel({ part, ...p }: PanelProps & { part: Exclude<TabKey, 'now'> | PanelKey }) {
  const Body = {
    agreement: Agreement,
    receipts: Receipts,
    review: Review,
    goals: Goals,
    children: Children,
    days: Days,
    spend: Spend,
  }[part];
  return <Body {...p} />;
}

function Fact({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.fact}>
      <Text variant="heading">{title}</Text>
      <Text variant="caption" tone="muted">
        {detail}
      </Text>
    </View>
  );
}

function Agreement({ group, ledger, members, me, agreement, writer }: PanelProps) {
  const go = useGo(group.id);
  const { colors } = useTheme();
  const a = t.home.agreement;
  const split = members.filter((m) => m.role !== 'observer');
  const set = split.some((m) => m.default_basis_points != null);
  const items = agreement?.items ?? [];
  const asked = ledger.preapprovals.filter((p) => p.status === 'pending').length;
  const waitingFor = missingMembers(agreement);
  const names = members.filter((m) => waitingFor.includes(m.id));
  const counts = items.some((i) => i.missing.length === 0)
    ? [a.some, a.someHint]
    : items.length
      ? [
          a.proposed,
          t.expenses.agreement.missing(names.map((m) => (m.id === me?.id ? t.groups.you : m.display_name)).join(', ')),
        ]
      : [a.asked, a.askedHint];
  return (
    <>
      <Section label={a.split} inset>
        {set ? (
          split.map((m) => {
            const bp = m.default_basis_points ?? 0;
            return (
              <View key={m.id} style={styles.share} accessible>
                <View style={styles.spread}>
                  <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
                    {m.id === me?.id ? t.groups.you : m.display_name}
                  </Text>
                  <Text variant="amount">{percentText(formatBasisPoints(bp))}</Text>
                </View>
                <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                  <BarFill ratio={bp / 10000} color={colors.bar} height={10} />
                </View>
              </View>
            );
          })
        ) : (
          <Fact title={a.equal} detail={a.equalHint} />
        )}
        {writer ? <Button label={a.change} variant="secondary" onPress={go('ajustes')} /> : null}
      </Section>
      <Section label={a.counts} inset>
        <Fact title={counts[0]} detail={counts[1]} />
        <View>
          <Rule />
          <ListRow icon="acuerdo" label={t.expenses.rules.title} onPress={go('reglas')} />
          <Rule />
          {group.requires_approval ? (
            <>
              <ListRow
                icon="aprobar"
                label={t.expenses.preapprovals.title}
                hint={asked ? `${t.expenses.preapprovals.status.pending} · ${asked}` : undefined}
                onPress={go('preaprobaciones')}
              />
              <Rule />
            </>
          ) : null}
          <ListRow icon="reparto" label={a.details} onPress={go('presupuesto')} />
        </View>
      </Section>
    </>
  );
}

function Review({ group, ledger, extras, me, month, loading }: PanelProps) {
  const go = useGo(group.id);
  const money = useMoney();
  const r = t.home.review;
  const show = (c: number) => money(c, group.currency);
  const sum = (xs: readonly number[]) => show(xs.reduce((a, x) => a + x, 0));
  if (loading) return <SkeletonList rows={4} />;
  const wait = awaitingMe(ledger.expenses, me?.id);
  const live = new Set(group.members.filter((m) => !m.left_at).map((m) => m.id));
  const left = extras.rules ? monthReceipts(extras.rules, ledger.expenses, live, me?.id, month).coming : null;
  const mine = myTransfers(ledger.balances, me?.id)[0];
  const name = (id: string) => group.members.find((m) => m.id === id)?.display_name ?? '?';
  const toReceipts = () => router.dismissTo({ pathname: '/grupos/[id]', params: { id: group.id, ver: 'receipts' } });
  const steps: [string, string, () => void][] = [
    [r.decide, wait.length ? r.left(wait.length, sum(wait.map((e) => e.amount_cents))) : r.decideNone, go('gastos')],
    [
      r.receipts,
      !left
        ? t.home.cards.unknownHint
        : left.length
          ? r.receiptsLeft(left.length, sum(left.map((x) => x.cents)))
          : r.receiptsNone,
      toReceipts,
    ],
    [
      r.settle,
      !ledger.balances.length
        ? t.home.cards.unknownHint
        : !mine
          ? r.settleNone
          : mine.to === me?.id
            ? r.theyPass(name(mine.from), show(mine.amount))
            : r.youPass(name(mine.to), show(mine.amount)),
      go(mine ? 'liquidar' : 'saldos'),
    ],
    [r.close, r.closeHint, go('presupuesto')],
  ];
  return (
    <Section label={r.steps}>
      {steps.map(([title, detail, to], i) => (
        <View key={title}>
          <Line
            lead={<Step n={i + 1} />}
            title={title}
            detail={detail}
            label={`${i + 1}. ${title}. ${detail}`}
            onPress={to}
          />
          <Rule />
        </View>
      ))}
    </Section>
  );
}

function Step({ n }: { n: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.step, { backgroundColor: colors.primarySoft }]}>
      <Text variant="amount" tone="primary" maxFontSizeMultiplier={1.2}>
        {n}
      </Text>
    </View>
  );
}

type Form = { kind: 'goal' | 'put' | 'out'; id: string | null; name: string; amount: string };

function Goals({ group, extras, loading, writer, reload }: PanelProps) {
  const g = t.home.goals;
  const money = useMoney();
  const { hidden } = useDiscreet();
  const { colors } = useTheme();
  const [form, setForm] = useState<Form | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const show = (c: number) => money(c, group.currency);

  if (loading) return <SkeletonList rows={2} />;
  if (!extras.goals)
    return (
      <View>
        <Notice message={g.failed} />
        <Button label={t.common.retry} variant="ghost" onPress={() => void reload()} />
      </View>
    );

  async function act(run: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await run();
      setForm(null);
      setAsking(null);
      attempt.current = null;
      await reload();
      setNotice({ message: g.saved, tone: 'info' });
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }
  const start = (kind: Form['kind'], goal?: Goal) => () => {
    setNotice(null);
    setAsking(null);
    setForm({
      kind,
      id: goal?.id ?? null,
      name: kind === 'goal' ? (goal?.name ?? '') : '',
      amount: kind === 'goal' && goal ? centsToInput(goal.target_cents) : '',
    });
  };
  const cents = form ? parseAmount(form.amount) : null;
  const valid = Boolean(cents && cents > 0 && (form?.kind !== 'goal' || form.name.trim()));
  const send = () => {
    if (!form || !valid || !cents) return;
    // Mismo contenido, misma clave: si la respuesta se pierde, repetir no apunta dos veces.
    attempt.current = attemptFor(attempt.current, form, () => Crypto.randomUUID());
    const { key } = attempt.current;
    void act(() =>
      form.kind === 'goal'
        ? saveGoal(group.id, form.name.trim(), cents, form.id, key)
        : putAside(form.id!, form.kind === 'out' ? -cents : cents, key),
    );
  };
  const editor = form ? (
    <View style={styles.form}>
      {form.kind === 'goal' ? (
        <TextField
          label={g.name}
          placeholder={g.namePlaceholder}
          value={form.name}
          onChangeText={(name) => setForm({ ...form, name })}
          maxLength={40}
          autoFocus
        />
      ) : null}
      <TextField
        label={form.kind === 'goal' ? g.target : g.amount}
        value={form.amount}
        onChangeText={(amount) => setForm({ ...form, amount })}
        keyboardType="decimal-pad"
        placeholder={centsToInput(0)}
        autoFocus={form.kind !== 'goal'}
        error={form.amount.trim() && !(cents && cents > 0) ? g.errors.amount : null}
        onSubmitEditing={send}
      />
      <Button
        label={form.kind === 'goal' ? g.save : form.kind === 'put' ? g.putGo : g.takeOutGo}
        loading={busy}
        disabled={!valid}
        onPress={send}
      />
      <Button label={g.cancel} variant="ghost" disabled={busy} onPress={() => setForm(null)} />
    </View>
  ) : null;

  return (
    <View style={styles.stack}>
      <View accessibilityLiveRegion="polite" style={notice ? undefined : styles.quiet}>
        {notice ? <Notice {...notice} /> : null}
      </View>
      {extras.goals.length ? null : <Text tone="muted">{g.none}</Text>}
      {extras.goals.map((goal) => {
        const pct = goalPercent(goal.saved_cents, goal.target_cents);
        const done = goal.saved_cents >= goal.target_cents;
        return (
          <View key={goal.id} style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.spread}>
              <Text variant="heading" style={styles.flex} accessibilityRole="header">
                {goal.name}
              </Text>
              <Text variant="heading">{hidden ? '' : percentText(pct)}</Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]} aria-hidden>
              <BarFill ratio={hidden ? 0 : pct / 100} color={colors.bar} height={14} />
            </View>
            <View style={styles.spread}>
              <Text variant="amount" style={styles.flex}>
                {g.progress(whole(show(goal.saved_cents)), whole(show(goal.target_cents)))}
              </Text>
              <Text variant="caption" tone="muted">
                {done ? g.done : g.left(whole(show(goal.target_cents - goal.saved_cents)))}
              </Text>
            </View>
            {goal.mine_cents ? (
              <Text variant="caption" tone="muted">
                {g.yours(show(goal.mine_cents))}
              </Text>
            ) : null}
            {!writer ? null : form?.id === goal.id ? (
              editor
            ) : asking === goal.id ? (
              <View style={styles.form}>
                <Text>{g.removeAsk}</Text>
                <Button
                  label={g.removeGo}
                  variant="danger"
                  loading={busy}
                  onPress={() => void act(() => archiveGoal(goal.id))}
                />
                <Button label={g.cancel} variant="ghost" disabled={busy} onPress={() => setAsking(null)} />
              </View>
            ) : (
              <View>
                <View style={styles.buttons}>
                  <Button label={g.put} style={styles.flex} onPress={start('put', goal)} />
                  {goal.mine_cents ? (
                    <Button label={g.takeOut} variant="secondary" style={styles.flex} onPress={start('out', goal)} />
                  ) : null}
                </View>
                <View style={styles.buttons}>
                  <Button label={g.edit} variant="ghost" style={styles.flex} onPress={start('goal', goal)} />
                  <Button
                    label={g.remove}
                    variant="ghost"
                    style={styles.flex}
                    onPress={() => {
                      setForm(null);
                      setAsking(goal.id);
                    }}
                  />
                </View>
              </View>
            )}
          </View>
        );
      })}
      {!writer ? null : form && !form.id ? (
        editor
      ) : (
        <Button
          label={g.add}
          variant={extras.goals.length ? 'secondary' : 'primary'}
          disabled={busy}
          onPress={start('goal')}
        />
      )}
    </View>
  );
}

function Failed({ message, reload, children }: { message: string; reload: () => Promise<void>; children?: ReactNode }) {
  return (
    <View>
      <Notice message={message} />
      <Button label={t.common.retry} variant="ghost" onPress={() => void reload()} />
      {children}
    </View>
  );
}

function Children({ group, ledger, extras, month, loading, reload }: PanelProps) {
  const go = useGo(group.id);
  const money = useMoney();
  const { hidden } = useDiscreet();
  const { colors } = useTheme();
  const c = t.home.children;
  if (loading) return <SkeletonList rows={2} />;
  if (!extras.children) return <Failed message={c.failed} reload={reload} />;
  const spent = byChild(inPeriod(ledger.expenses, month));
  const total = [...spent.values()].reduce((a, x) => a + x, 0);
  const rows = [
    ...extras.children.filter((x) => !x.archived_at || spent.has(x.id)).map((x) => ({ id: x.id, name: x.name })),
    ...(spent.has(null) ? [{ id: null, name: c.nobody }] : []),
  ];
  return (
    <View style={styles.stack}>
      {extras.children.length ? (
        <Section label={c.month} inset>
          {rows.map((x) => {
            const cents = spent.get(x.id) ?? 0;
            return (
              <View key={x.id ?? 'none'} style={styles.share} accessible>
                <View style={styles.spread}>
                  <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
                    {x.name}
                  </Text>
                  <Text variant="amount">{money(cents, group.currency)}</Text>
                </View>
                <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                  <BarFill
                    ratio={total && !hidden ? cents / total : 0}
                    color={x.id ? colors.bar : colors.barSoft}
                    height={10}
                  />
                </View>
              </View>
            );
          })}
        </Section>
      ) : (
        <Text tone="muted">{c.none}</Text>
      )}
      <Button label={c.manage} variant="secondary" onPress={go('presupuesto')} />
    </View>
  );
}

/** Los recibos del mes: lo que viene, quién lo paga, y lo que ya se ha apuntado solo. */
function Receipts({ group, ledger, extras, me, month, today, writer, loading, reload }: PanelProps) {
  const go = useGo(group.id);
  const money = useMoney();
  const r = t.home.receipts;
  if (loading) return <SkeletonList rows={4} />;
  if (!extras.rules) return <Failed message={r.error} reload={reload} />;
  const live = new Set(group.members.filter((m) => !m.left_at).map((m) => m.id));
  const { coming, done } = monthReceipts(extras.rules, ledger.expenses, live, me?.id, month);
  const name = (id: string) => group.members.find((m) => m.id === id)?.display_name ?? '?';
  const show = (c: number) => money(c, group.currency);
  const row = (x: Receipt) => {
    const mine = x.payer === me?.id;
    const l = t.expenses.list;
    const who = x.expense
      ? (mine ? l.paidByYou : l.paidBy(name(x.payer))).replace(/^./, (c) => c.toLowerCase())
      : mine
        ? t.home.cards.youPay
        : t.home.cards.pays(name(x.payer));
    const detail = `${dayWords(x.date, today)} · ${who}`;
    const share = t.home.list.share(show(x.mine));
    return (
      <View key={x.key}>
        <Line
          title={x.name}
          detail={detail}
          amount={show(x.cents)}
          side={
            <Text variant="caption" tone="muted">
              {share}
            </Text>
          }
          label={[x.name, show(x.cents), detail, share].join(', ')}
          onPress={
            x.expense
              ? () =>
                  router.push({
                    pathname: '/grupos/[id]/gasto/[expenseId]',
                    params: { id: group.id, expenseId: x.expense!.id },
                  })
              : go('recurrentes')
          }
        />
        <Rule />
      </View>
    );
  };
  const paid = done.reduce((a, x) => a + x.cents, 0);
  return (
    <View style={styles.stack}>
      {coming.length ? <Section label={r.coming}>{coming.map(row)}</Section> : null}
      {done.length ? (
        <Section label={r.done} action={<Text variant="amount">{show(paid)}</Text>}>
          {done.map(row)}
        </Section>
      ) : null}
      {writer ? (
        <Button label={r.add} variant={extras.rules.length ? 'secondary' : 'primary'} onPress={go('recurrentes')} />
      ) : null}
      {extras.rules.length ? (
        <Button
          label={r.title}
          variant="ghost"
          onPress={() =>
            router.push(calendarHref(month > today ? month : today, 'mes', { groups: [group.id], kinds: ['recibos'] }))
          }
        />
      ) : null}
    </View>
  );
}

/** Días que se pintan de una vez; el resto, en la lista de gastos. */
const DAYS = 14;

function Days({ group, ledger, me, today, loading }: PanelProps) {
  const go = useGo(group.id);
  const money = useMoney();
  if (loading) return <SkeletonList rows={4} />;
  const days = byDay(ledger.expenses);
  if (!days.length) return <Text tone="muted">{t.home.days.none}</Text>;
  const name = (id: string) => group.members.find((m) => m.id === id)?.display_name ?? '?';
  return (
    <View style={styles.stack}>
      {days.slice(0, DAYS).map((d) => (
        <Section
          key={d.date}
          label={dayWords(d.date, today)}
          action={d.cents ? <Text variant="amount">{money(d.cents, group.currency)}</Text> : null}>
          {d.expenses.map((e) => {
            const payer = e.payers[0]?.member_id ?? '';
            return (
              <View key={e.id}>
                <ExpenseLine
                  expense={e}
                  me={me?.id}
                  detail={payer === me?.id ? t.expenses.list.paidByYou : t.expenses.list.paidBy(name(payer))}
                  onPress={() =>
                    router.push({
                      pathname: '/grupos/[id]/gasto/[expenseId]',
                      params: { id: group.id, expenseId: e.id },
                    })
                  }
                />
                <Rule />
              </View>
            );
          })}
        </Section>
      ))}
      {days.length > DAYS ? <Button label={t.home.seeAll} variant="secondary" onPress={go('gastos')} /> : null}
    </View>
  );
}

function Spend({ group, ledger, month, loading }: PanelProps) {
  const go = useGo(group.id);
  const money = useMoney();
  const { hidden } = useDiscreet();
  const { colors } = useTheme();
  if (loading) return <SkeletonList rows={3} />;
  const rows = byCategory(inPeriod(ledger.expenses, templateOf(group.kind).period === 'month' ? month : null));
  if (!rows.length) return <Text tone="muted">{t.home.spend.none}</Text>;
  const total = rows.reduce((a, x) => a + x.cents, 0);
  return (
    <View style={styles.stack}>
      <Section label={t.home.spend.total} action={<Text variant="amount">{money(total, group.currency)}</Text>} inset>
        {rows.map((x) => (
          <View key={x.category} style={styles.share} accessible>
            <View style={styles.spread}>
              <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
                {categoryLabel(x.category)}
              </Text>
              <Text variant="amount">{money(x.cents, group.currency)}</Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
              <BarFill ratio={hidden ? 0 : x.cents / total} color={colors.bar} height={10} />
            </View>
          </View>
        ))}
      </Section>
      <Button label={t.home.spend.months} variant="secondary" onPress={go('estadisticas')} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  // Vacío, el aviso no deja hueco.
  quiet: { marginBottom: -space.xl },
  flex: { flex: 1, minWidth: 0 },
  fact: { gap: space.xs },
  share: { gap: space.sm },
  spread: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  track: { borderRadius: radius.pill, overflow: 'hidden' },
  step: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  box: { borderWidth: 1, borderRadius: radius.panel, padding: space.xl, gap: space.md },
  form: { gap: space.md, paddingTop: space.sm },
  buttons: { flexDirection: 'row', gap: space.sm },
});
