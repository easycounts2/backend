import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { fly, ringSize, shareFraction, useMarkSize } from '@/components/brand';
import { LoadState } from '@/components/LoadState';
import {
  Amount,
  Avatar,
  Button,
  Columns,
  ListRow,
  Notice,
  Rule,
  Screen,
  Section,
  ScreenSkeleton,
  Text,
  TextField,
  useWide,
} from '@/components/ui';
import { type CurrencyCode, localizeDecimal } from '@/domain';
import {
  answerInfo,
  askInfo,
  decideExpense,
  deleteExpense,
  disputeExpense,
  eraseReceipt,
  expenseErrorMessage,
  getExpense,
  listExpenses,
  receiptUrl,
  removeReceipt,
  uploadReceipt,
  withdrawDispute,
} from '@/features/expenses/api';
import { canDispute, hasOpenQuestion } from '@/features/expenses/approvalRules';
import { DateLink } from '@/features/calendar/DateLink';
import { categoryLabel } from '@/features/expenses/categories';
import { useExpense, useMyReceipts } from '@/features/expenses/hooks';
import { canManageExpense, decisionLanded, formatDateEs, isoDate, needsMyDecision } from '@/features/expenses/rules';
import type { Expense } from '@/features/expenses/types';
import { ReceiptPreview } from '@/features/expenses/ReceiptPreview';
import { RepeatSection } from '@/features/expenses/RepeatSection';
import { useRepeat } from '@/features/expenses/useRepeat';
import { CalmWritingHelp } from '@/features/expenses/CalmWritingHelp';
import { useGroup } from '@/features/groups/hooks';
import { canWrite, isAdminRole, myMember } from '@/features/groups/rules';
import { ExpenseMark } from '@/features/ledger/ExpenseMark';
import { useNoMessages } from '@/features/safety/api';
import { PhrasePicker } from '@/features/safety/PhrasePicker';
import { useReportChannel } from '@/features/reports/api';
import { t } from '@/i18n';
import { serverMessage } from '@/i18n/serverMessages';
import { analytics, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { openLater } from '@/lib/openLater';
import { canUseCamera, pickPdf, pickPhoto } from '@/lib/pickPhoto';
import { space } from '@/theme';
import { remember } from '@/lib/offlineCache';
import { useMotionAllowed } from '@/lib/motion';
import { useMoney } from '@/lib/discreet';
import { goBackOr } from '@/lib/upFrom';

export default function ExpenseDetail() {
  const money = useMoney();
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId: string }>();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const full = useMarkSize(500);
  const wide = useWide();
  const { data: group, loading: groupLoading, error: groupError, reload: reloadGroup } = useGroup(id);
  const { on: quiet } = useNoMessages(id);
  const { data: expense, loading, error, reload } = useExpense(expenseId);
  // Con recibo, el símbolo cede sitio: la foto se ve antes de decidir, sin bajar.
  const size = expense?.receipt_path ? Math.min(full, 268) : full;
  const channel = useReportChannel();
  const { rule: repeats, reload: reloadRule } = useRepeat(expense);
  const [mode, setMode] = useState<'idle' | 'reject' | 'delete' | 'ask' | 'answer' | 'dispute'>('idle');
  const [reason, setReason] = useState('');
  /** El recibo que se va a quitar o borrar, a la espera del segundo toque. */
  const [askRemove, setAskRemove] = useState<string | null>(null);
  const { mine: myOwn, reload: reloadOwn } = useMyReceipts(expenseId);
  const [busy, setBusy] = useState(false);
  /** Recién decidido: el siguiente que te toca, o null si ya no queda ninguno. */
  const [next, setNext] = useState<Expense | null | undefined>(undefined);
  const ok = useMotionAllowed();
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  if ((loading && !expense) || (groupLoading && !group)) {
    return (
      <Screen>
        <ScreenSkeleton circle={ringSize(size)} />
      </Screen>
    );
  }
  if (!expense || !group) {
    return (
      <LoadState
        loading={false}
        error={error ?? groupError ?? notice?.message}
        onRetry={() => void Promise.all([reload(), reloadGroup()])}
        backTo={`/grupos/${id}`}
      />
    );
  }

  const d = t.expenses.detail;
  const me = myMember(group, userId);
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const name = (mid: string) => names.get(mid) ?? '?';
  const creator = group.members.find((m) => m.user_id === expense.created_by)?.display_name ?? '—';
  const myApproval = expense.approvals.find((a) => a.member_id === me?.id);
  const mine =
    (needsMyDecision(expense, me?.id) || myApproval?.decision === 'info') &&
    expense.status === 'pending' &&
    !group.archived_at;
  const localDate = (ts: string) => formatDateEs(isoDate(new Date(ts)));
  const now = Date.now();
  const writer = canWrite(me?.role, isGuest) && !group.archived_at;
  const r = t.expenses.receipt;

  async function pickReceipt(from: 'library' | 'camera' | 'pdf') {
    setNotice(null);
    const asset = from === 'pdf' ? await pickPdf() : await pickPhoto(from);
    if (asset === 'denied') return setNotice({ message: r.cameraDenied, tone: 'danger' });
    if (!asset) return;
    await act(async () => {
      const body = await (await fetch(asset.uri)).arrayBuffer();
      await uploadReceipt({
        groupId: group!.id,
        expenseId: expense!.id,
        name: Crypto.randomUUID(),
        body,
        mime: asset.mime,
      });
      await reloadOwn();
    }, r.added);
  }

  async function openReceipt(path: string) {
    setNotice(null);
    try {
      await openLater(() => receiptUrl(path));
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    }
  }

  const manage = canManageExpense(expense, userId, me?.role) && !group.archived_at;
  // Quien no lo subió pero administra lo puede quitar, igual que en el servidor (receipt_seen), hasta que alguien decida.
  const removable =
    manage &&
    !myOwn.some((x) => x.current) &&
    Boolean(expense.receipt_path) &&
    !group.members.some(
      (m) =>
        m.user_id &&
        m.user_id !== expense.created_by &&
        (expense.approvals.some((a) => a.member_id === m.id && a.decision !== null) ||
          (expense.status !== 'pending' && expense.shares.some((x) => x.member_id === m.id && x.amount_cents !== 0))),
    );
  const openQuestion = hasOpenQuestion(expense);
  const disputable = canDispute(expense, me?.id, userId) && !group.archived_at;
  const myDispute = expense.status === 'disputed' && !!me && expense.disputed_by === me.id;
  const messages = [...(expense.messages ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));

  function decided(decision: 'accepted' | 'rejected') {
    analytics
      .isFirst('expense_decided')
      .then((first) => track('expense_decided', { decision, first }))
      .catch(() => undefined);
  }

  /** Decidir no termina en un callejón: se ofrece lo siguiente. Si no se puede leer, se vuelve al grupo. */
  async function lookAhead() {
    const all = await listExpenses(group!.id).catch(() => []);
    setNext(all.find((e) => e.id !== expense!.id && e.status === 'pending' && needsMyDecision(e, me?.id)) ?? null);
  }

  function goNext(to: Expense) {
    remember(`expense.${to.id}`, to);
    if (ok) fly(`expense:${expense!.id}`, `expense:${to.id}`);
    router.replace({ pathname: '/grupos/[id]/gasto/[expenseId]', params: { id: group!.id, expenseId: to.id } });
  }

  async function act(
    fn: () => Promise<unknown>,
    ok: string | null,
    after?: () => void,
    sent?: 'accepted' | 'rejected',
  ) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setMode('idle');
      setReason('');
      // Al aceptar no hay aviso: las barras se alinean y la línea de estado lo cuenta.
      if (ok) setNotice({ message: ok, tone: 'info' });
      if (after) after();
      else await reload();
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
      // Si se rechazó porque el gasto cambió, lo que hay en pantalla ya no es cierto: se vuelve a leer.
      await reload().catch(() => {});
      // Y si la decisión llegó pero se perdió la respuesta, no ha fallado nada: el aviso mentiría.
      const now = sent ? await getExpense(expense!.id).catch(() => null) : null;
      if (now && sent && decisionLanded(now, me?.id, sent)) {
        setMode('idle');
        setReason('');
        setNotice(ok ? { message: ok, tone: 'info' } : null);
      }
    } finally {
      setBusy(false);
    }
  }

  const share = expense.shares.find((x) => x.member_id === me?.id)?.amount_cents ?? 0;
  const deciding = mine && mode === 'idle';
  const payerNames = expense.payers.map((p) => (p.member_id === me?.id ? t.groups.you : name(p.member_id))).join(', ');
  // Quién paga, cuánto le toca y qué ha dicho: una fila por persona, no tres listas.
  const people = [...new Set([...expense.shares, ...expense.payers, ...expense.approvals].map((x) => x.member_id))];

  // Una sola línea dice en qué punto está; lo demás son detalles.
  const state =
    expense.status === 'rejected'
      ? d.rejectedNotice
      : expense.status === 'disputed'
        ? d.disputedNotice
        : expense.status === 'pending'
          ? openQuestion && manage
            ? d.waitingAnswer
            : d.notCounting
          : expense.approval_mode === 'urgent' && expense.doc_due && !expense.receipt_path
            ? d.docDue(formatDateEs(expense.doc_due))
            : expense.approval_mode === 'inform' && expense.decide_by && Date.parse(expense.decide_by) > now
              ? d.disputeBy(localDate(expense.decide_by))
              : d.counting;

  const said = (a: (typeof expense.approvals)[number]) =>
    a.decision === 'accepted'
      ? a.by_silence
        ? d.approvalSilence
        : d.approvalAccepted
      : a.decision === 'rejected'
        ? d.approvalRejected(a.reason ?? '')
        : a.decision === 'info'
          ? d.approvalInfo(a.reason ?? '')
          : d.approvalPending;

  // El fallo va junto a los botones: en el móvil, la línea de estado puede quedar detrás de la barra.
  const failure = notice?.tone === 'danger' ? notice.message : null;
  const decision = deciding ? (
    <View style={styles.decision}>
      <Notice message={failure} />
      <View style={styles.actions}>
        <Button
          label={d.reject}
          variant="secondary"
          style={styles.flex}
          disabled={busy}
          onPress={() => setMode('reject')}
        />
        <Button
          label={d.accept}
          loading={busy}
          style={styles.accept}
          onPress={() =>
            act(
              () =>
                decideExpense(expense, true)
                  .then(() => decided('accepted'))
                  .then(lookAhead),
              null,
              undefined,
              'accepted',
            )
          }
        />
      </View>
    </View>
  ) : next && mode === 'idle' ? (
    <Button label={d.next(next.description)} onPress={() => goNext(next)} />
  ) : next === null && mode === 'idle' ? (
    <Button label={d.toGroup} variant="secondary" onPress={() => goBackOr(`/grupos/${group.id}`)} />
  ) : null;

  const writing = mode === 'ask' || mode === 'answer' || mode === 'dispute' || mode === 'reject' ? FORMS[mode] : null;

  return (
    <Screen wide title={expense.description} dock={wide ? null : decision}>
      <Stack.Screen options={{ title: d.title }} />
      <Columns
        lead={
          <>
            <View style={styles.head}>
              <Text variant="display" accessibilityRole="header">
                {expense.description}
              </Text>
              <Text variant="heading" style={styles.total}>
                {d.paid(
                  payerNames,
                  money(expense.amount_cents, expense.currency),
                  expense.payers.every((p) => p.member_id === me?.id),
                )}
              </Text>
              <DateLink
                date={expense.spent_at}
                more={[
                  categoryLabel(expense.category),
                  expense.is_extraordinary ? t.expenses.list.extraordinary : null,
                ]}
              />
            </View>

            {/* Al escribir, la pantalla es solo eso: el símbolo deja sitio a tus palabras. */}
            {writing ? (
              <View style={styles.gap}>
                {quiet ? (
                  <>
                    <Text tone="muted">{t.safety.noMessagesOn}</Text>
                    <PhrasePicker
                      kind={mode === 'ask' || mode === 'answer' ? mode : 'reason'}
                      label={d[writing.label]}
                      value={reason}
                      onChange={setReason}
                    />
                  </>
                ) : (
                  <>
                    <TextField
                      label={d[writing.label]}
                      hint={writing.hint ? d[writing.hint] : undefined}
                      value={reason}
                      onChangeText={setReason}
                      maxLength={mode === 'reject' ? 300 : 500}
                      multiline
                      autoFocus
                    />
                    <CalmWritingHelp mode={mode as keyof typeof FORMS} value={reason} onChange={setReason} />
                  </>
                )}
                <Notice message={notice?.tone === 'danger' ? notice.message : null} />
                <View style={styles.actions}>
                  <Button label={d.cancel} variant="secondary" style={styles.flex} onPress={() => setMode('idle')} />
                  <Button
                    label={d[writing.confirm]}
                    variant={mode === 'dispute' || mode === 'reject' ? 'danger' : 'primary'}
                    style={styles.accept}
                    loading={busy}
                    disabled={reason.trim().length < (mode === 'answer' ? 2 : 3)}
                    onPress={() =>
                      mode === 'ask'
                        ? act(() => askInfo(expense.id, reason.trim()), d.asked)
                        : mode === 'answer'
                          ? act(() => answerInfo(expense.id, reason.trim()), d.answered)
                          : mode === 'dispute'
                            ? act(() => disputeExpense(expense.id, reason.trim()), d.disputed)
                            : act(
                                () =>
                                  decideExpense(expense, false, reason.trim())
                                    .then(() => decided('rejected'))
                                    .then(lookAhead),
                                d.rejected,
                                undefined,
                                'rejected',
                              )
                    }
                  />
                </View>
              </View>
            ) : (
              <>
                <View style={styles.circle}>
                  <ExpenseMark
                    size={size}
                    mine={share}
                    total={expense.amount_cents}
                    others={expense.shares.filter((x) => x.member_id !== me?.id && x.amount_cents > 0).length}
                    currency={expense.currency as CurrencyCode}
                    status={expense.status}
                    flight={{ id: `expense:${expense.id}`, back: `group:${group.id}` }}
                  />
                </View>
                <View style={styles.state} accessibilityLiveRegion="polite">
                  <Text variant="bodyStrong" style={styles.center} tone={failure && !deciding ? 'danger' : 'default'}>
                    {(failure && deciding ? null : notice?.message) ?? state}
                  </Text>
                  {expense.status === 'pending' && expense.decide_by ? (
                    <Text variant="caption" tone="muted" style={styles.center}>
                      {d.decideBy(localDate(expense.decide_by))}
                    </Text>
                  ) : null}
                  {deciding && repeats?.active ? (
                    <Text variant="caption" tone="muted" style={styles.center}>
                      {t.expenses.repeat.deciding}
                    </Text>
                  ) : null}
                </View>
                {wide ? decision : null}
                {expense.receipt_path ? (
                  <ReceiptPreview path={expense.receipt_path} onOpen={() => void openReceipt(expense.receipt_path!)} />
                ) : null}
                {deciding && myApproval?.decision !== 'info' ? (
                  <Button label={d.askInfo} variant="ghost" onPress={() => setMode('ask')} />
                ) : null}
                {openQuestion && manage ? <Button label={d.answer} onPress={() => setMode('answer')} /> : null}
                {disputable ? <Button label={d.dispute} variant="ghost" onPress={() => setMode('dispute')} /> : null}
                {myDispute ? (
                  <Button
                    label={d.withdraw}
                    loading={busy}
                    onPress={() => act(() => withdrawDispute(expense.id), d.withdrawn)}
                  />
                ) : null}
              </>
            )}
          </>
        }>
        <Section label={`${d.split} · ${t.expenses.splitKinds[expense.split]}`}>
          {people.map((mid) => {
            const paid = expense.payers.find((p) => p.member_id === mid);
            const part = expense.shares.find((x) => x.member_id === mid);
            const answer = expense.approvals.find((a) => a.member_id === mid);
            const line = [
              paid ? d.paidShort(money(paid.amount_cents, expense.currency)) : null,
              answer ? said(answer) : null,
            ].filter(Boolean);
            return (
              <Fragment key={mid}>
                <View style={styles.person}>
                  <Avatar name={name(mid)} size={40} />
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{mid === me?.id ? t.groups.you : name(mid)}</Text>
                    {line.length ? (
                      <Text variant="caption" tone="muted">
                        {line.join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                  <Amount cents={part?.amount_cents ?? 0} currency={expense.currency} />
                </View>
                <Rule />
              </Fragment>
            );
          })}
        </Section>

        <RepeatSection
          expense={expense}
          group={group}
          rule={repeats}
          canMake={manage && !isGuest}
          canStop={writer && (repeats?.created_by === userId || isAdminRole(me?.role))}
          fraction={shareFraction(share, expense.amount_cents)}
          busy={busy}
          act={(fn, ok) => act(fn, ok, () => void Promise.all([reload(), reloadRule()]))}
        />

        {messages.length > 0 ? (
          <Section label={d.history}>
            {messages.map((m) => (
              <Fragment key={m.id}>
                <View style={styles.message}>
                  <Text>{m.kind === 'system' ? serverMessage(m.body) : m.body}</Text>
                  <Text variant="caption" tone="muted">
                    {[
                      m.member_id ? name(m.member_id) : d.systemAuthor,
                      d.messageKinds[m.kind],
                      localDate(m.created_at),
                    ].join(' · ')}
                  </Text>
                </View>
                <Rule />
              </Fragment>
            ))}
          </Section>
        ) : null}

        <Section label={r.title}>
          {expense.note ? <Text style={styles.message}>{expense.note}</Text> : null}
          {/* El tique va arriba, junto a la decisión: aquí, lo que se puede hacer con él. */}
          {!expense.receipt_path && !writer ? (
            <Text tone="muted" style={styles.message}>
              {r.none}
            </Text>
          ) : null}
          {writer ? (
            <ListRow
              icon="ticket"
              label={expense.receipt_path ? r.replace : r.add}
              hint={r.hint}
              disabled={busy}
              onPress={() => void pickReceipt('library')}
            />
          ) : null}
          {writer ? (
            <>
              <Rule />
              <ListRow icon="ticket" label={r.pdf} disabled={busy} onPress={() => void pickReceipt('pdf')} />
            </>
          ) : null}
          {removable ? (
            <>
              <Rule />
              <ListRow
                icon="ticket"
                label={askRemove === 'quitar' ? r.removeSure : r.remove}
                hint={r.removeHint}
                danger
                disabled={busy}
                onPress={() =>
                  askRemove === 'quitar'
                    ? void act(
                        () => removeReceipt(expense.id),
                        r.removed,
                        () => {
                          setAskRemove(null);
                          void reload();
                        },
                      )
                    : setAskRemove('quitar')
                }
              />
            </>
          ) : null}
          {writer && canUseCamera ? (
            <>
              <Rule />
              <ListRow icon="ticket" label={r.camera} disabled={busy} onPress={() => void pickReceipt('camera')} />
            </>
          ) : null}
          {myOwn.map((x) => {
            const sure = askRemove === x.path;
            return (
              <Fragment key={x.path}>
                {writer || expense.receipt_path ? <Rule /> : null}
                <ListRow
                  icon="ticket"
                  label={sure ? r.eraseSure : x.current ? r.erase : r.eraseOld(localDate(x.uploaded_at))}
                  hint={x.current ? (sure ? r.eraseSureHint : r.eraseHint) : sure ? r.eraseOldSureHint : r.eraseOldHint}
                  danger
                  disabled={busy}
                  onPress={() =>
                    sure
                      ? void act(
                          () => eraseReceipt(expense.id, x.path),
                          r.erased,
                          () => {
                            setAskRemove(null);
                            void Promise.all([reload(), reloadOwn()]);
                          },
                        )
                      : setAskRemove(x.path)
                  }
                />
              </Fragment>
            );
          })}
        </Section>

        <Text variant="caption" tone="muted">
          {[
            d.createdBy(creator, formatDateEs(expense.created_at)),
            expense.approval_mode ? d.modes[expense.approval_mode] : null,
            expense.orig_currency && expense.orig_amount_cents && expense.fx_rate && expense.fx_date
              ? t.expenses.form.fx.shown(
                  money(expense.orig_amount_cents, expense.orig_currency),
                  localizeDecimal(String(expense.fx_rate)),
                  formatDateEs(expense.fx_date),
                )
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>

        {manage && mode === 'idle' ? (
          <View style={styles.actions}>
            <Button
              label={d.edit}
              variant="secondary"
              style={styles.flex}
              onPress={() =>
                router.push({ pathname: '/grupos/[id]/gasto/nuevo', params: { id: group.id, expenseId: expense.id } })
              }
            />
            <Button label={d.delete} variant="danger" style={styles.flex} onPress={() => setMode('delete')} />
          </View>
        ) : null}

        {mode === 'delete' ? (
          <Section label={d.deleteTitle}>
            <View style={styles.form}>
              <Text>{d.deleteBody}</Text>
              {repeats?.active ? <Text>{t.expenses.repeat.deleteNote}</Text> : null}
              {quiet ? (
                <PhrasePicker kind="reason" label={d.deleteReason} value={reason} onChange={setReason} />
              ) : (
                <TextField label={d.deleteReason} value={reason} onChangeText={setReason} maxLength={300} />
              )}
              <View style={styles.actions}>
                <Button label={d.cancel} variant="secondary" style={styles.flex} onPress={() => setMode('idle')} />
                <Button
                  label={d.deleteConfirm}
                  variant="danger"
                  style={styles.flex}
                  loading={busy}
                  onPress={() =>
                    act(() => deleteExpense(expense.id, reason.trim() || undefined), d.deletedOk, router.back)
                  }
                />
              </View>
            </View>
          </Section>
        ) : null}

        {channel?.open && mode === 'idle' ? (
          <Button
            label={t.reports.titleExpense}
            variant="ghost"
            onPress={() => router.push({ pathname: '/denunciar', params: { gasto: expense.id } })}
          />
        ) : null}
      </Columns>
    </Screen>
  );
}

/** Los cuatro momentos en que se escribe algo a otra persona: mismo sitio, mismas piezas. */
const FORMS = {
  reject: { label: 'rejectReason', hint: 'rejectReasonHint', confirm: 'rejectConfirm' },
  ask: { label: 'askInfoLabel', hint: 'askInfoHint', confirm: 'askInfoConfirm' },
  answer: { label: 'answerLabel', hint: null, confirm: 'answerConfirm' },
  dispute: { label: 'disputeLabel', hint: 'disputeHint', confirm: 'disputeConfirm' },
} as const;

const styles = StyleSheet.create({
  head: { gap: space.xs },
  total: { fontVariant: ['tabular-nums'], marginTop: space.xs },
  circle: { marginHorizontal: -space.sm, alignItems: 'center' },
  state: { gap: space.xs },
  center: { textAlign: 'center' },
  flex: { flex: 1 },
  accept: { flex: 1.6 },
  gap: { gap: space.lg },
  form: { gap: space.lg, paddingVertical: space.lg },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingVertical: space.sm },
  decision: { gap: space.sm },
  actions: { flexDirection: 'row', gap: space.md },
  message: { gap: space.xs, paddingVertical: space.md },
});
