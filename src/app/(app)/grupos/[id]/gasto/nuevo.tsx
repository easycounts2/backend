import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, type TextInput, useWindowDimensions, View } from 'react-native';

import { GuestBanner } from '@/components/GuestBanner';
import { shareFraction, useMarkSize } from '@/components/brand';
import { LoadState } from '@/components/LoadState';
import { MovementsDoor } from '@/components/MovementsDoor';
import {
  Button,
  Checkbox,
  ChipGroup,
  Columns,
  ListRow,
  Notice,
  Rule,
  Screen,
  Section,
  ScreenSkeleton,
  Text,
  TextField,
  useToast,
  useWide,
} from '@/components/ui';
import { SHOW_MOVEMENTS } from '@/features/bank/available';
import { centsToInput, type CurrencyCode, formatCents, localizeDecimal, parseAmount } from '@/domain';
import {
  expenseErrorMessage,
  getExpense,
  listExpenses,
  listPreapprovals,
  listRules,
  saveExpense,
  uploadReceipt,
} from '@/features/expenses/api';
import { isRunning, rulesInForce } from '@/features/expenses/agreement';
import { expectedMode } from '@/features/expenses/approvalRules';
import { useAgreement } from '@/features/expenses/useAgreement';
import { categoryLabel } from '@/features/expenses/categories';
import { CategoryChips } from '@/features/expenses/CategoryChips';
import { NOTE_MAX, withBreakdown, withoutBreakdown } from '@/features/expenses/breakdown';
import { freshSplit, typeAmount, typeShare } from '@/features/expenses/hand';
import { ItemsEditor, newItem } from '@/features/expenses/ItemsEditor';
import { PeoplePicker } from '@/features/expenses/PeoplePicker';
import { SplitDoor } from '@/features/expenses/SplitDoor';
import { splitMath } from '@/features/expenses/splitMath';
import { type Saved, undoSaved } from '@/features/expenses/undo';
import { RepeatChoice } from '@/features/expenses/RepeatChoice';
import { isNetworkError } from '@/features/expenses/outbox';
import { ReceiptButton, ReceiptPanel, type ScannedReceipt, useReceiptPhoto } from '@/features/expenses/ReceiptScan';
import { suggestCategory } from '@/features/expenses/suggest';
import { carry, type EntryFrom, lastGroup, openExpense, writableGroups } from '@/features/expenses/entry';
import { type LastSplit, lastSplitFor, sameSplit } from '@/features/expenses/lastSplit';
import { queueExpense } from '@/features/expenses/outboxStore';
import { useCategorySuggest } from '@/features/expenses/useCategorySuggest';
import {
  computeDraft,
  defaultValues,
  type ExpenseDraft,
  formatBasisPoints,
  itemsTotal,
  myBalanceEffect,
  type SplitItem,
} from '@/features/expenses/draft';
import { fetchEcbRate, parseRate, toGroupCents } from '@/features/expenses/fx';
import { formatDateEs, isoDate, parseDateEs } from '@/features/expenses/rules';
import { CURRENCIES } from '@/features/groups/kinds';
import type { ApprovalRule, Expense, Preapproval, Recurrence, SplitKind } from '@/features/expenses/types';
import { useGroup, useGroups } from '@/features/groups/hooks';
import { assignChild, listChildren, listPresetRows } from '@/features/planning/api';
import { groupPresets, presetFor } from '@/features/planning/rules';
import type { Child, SplitPreset } from '@/features/planning/types';
import { activeMembers, canWrite, myMember, sortMembers } from '@/features/groups/rules';
import { dragSplit, evenShare } from '@/features/expenses/dragSplit';
import { SplitDial } from '@/features/ledger/SplitDial';
import { useNoMessages } from '@/features/safety/api';
import { percentText, t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { refreshVisible } from '@/lib/refresh';
import { useLeaveGuard } from '@/lib/useLeaveGuard';
import { analytics, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { fonts, space } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

const WAYS: (SplitKind | 'items')[] = ['equal', 'percent', 'shares', 'exact', 'items'];

/** Al cambiar de grupo cambian las personas y el reparto: es otro formulario, con lo ya escrito. */
export default function ExpenseFormScreen() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId?: string }>();
  return <ExpenseForm key={`${id}:${expenseId ?? ''}`} />;
}

function ExpenseForm() {
  const { id, expenseId, desde } = useLocalSearchParams<{ id: string; expenseId?: string; desde?: EntryFrom }>();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const wide = useWide();
  const money = useMoney();
  const catSuggest = useCategorySuggest();
  const toast = useToast();
  const { hidden } = useDiscreet();
  const { data: group, loading, error, reload } = useGroup(id);
  /** Sube al reintentar la carga del gasto que se edita. */
  const [again, setAgain] = useState(0);
  const [editError, setEditError] = useState<string | null>(null);
  const editing = Boolean(expenseId);

  // Desde el inicio, la búsqueda o un acceso directo: se ve en qué grupo va y se puede cambiar.
  const [carried] = useState(() => (id ? carry.peek(id) : null));
  useEffect(() => carry.clear(), []);
  const pick = !editing && (desde === 'home' || desde === 'activity' || desde === 'shortcut');
  const { data: allGroups } = useGroups();
  const [choosing, setChoosing] = useState(false);
  const [past, setPast] = useState<Expense[]>([]);

  const [edited, setDraft] = useState<ExpenseDraft | null>(null);
  const [date, setDate] = useState(formatDateEs(isoDate()));
  const [note, setNote] = useState('');
  const { agreement } = useAgreement(id);
  const auto = isRunning(agreement, null);
  const { on: quiet } = useNoMessages(id);
  const [extraordinary, setExtraordinary] = useState(false);
  const [preapprovalId, setPreapprovalId] = useState<string | null>(null);
  const [preapprovals, setPreapprovals] = useState<Preapproval[]>([]);
  const [rules, setRules] = useState<ApprovalRule[]>([]);
  const [children, setChildren] = useState<Child[]>([]);
  const [presets, setPresets] = useState<SplitPreset[]>([]);
  const [childId, setChildId] = useState<string | null>(null);
  const [savedChildId, setSavedChildId] = useState<string | null>(null);
  const [appliedPreset, setAppliedPreset] = useState<string | null>(null);
  /** Cada cuánto se repite el gasto nuevo. null = una sola vez. */
  const [repeat, setRepeat] = useState<Recurrence | null>(null);
  const [repeats, setRepeats] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [details, setDetails] = useState(false);
  /** null = como toque: plegado en el móvil, a la vista en escritorio, donde hay sitio. */
  const [adjusting, setAdjusting] = useState<boolean | null>(null);
  const [live, setLive] = useState<number | null>(null);
  const size = Math.min(useMarkSize(470), 288);
  const short = useWindowDimensions().height < 700;
  /** Pagado en otra divisa: importe y tipo como texto, fecha y origen del tipo. null = divisa del grupo. */
  const [fx, setFx] = useState<{
    currency: string;
    amount: string;
    rate: string;
    date: string | null;
    source: 'ecb' | 'manual';
  } | null>(null);
  const [fxLoading, setFxLoading] = useState(false);
  const photo = useReceiptPhoto(!editing);
  const { scan } = photo;
  /** Las partes guardadas al abrir: si cambian, el desglose que hubiera en la nota deja de valer. */
  const [savedShares, setSavedShares] = useState<string | null>(null);
  /** Lo guardado al abrir para editar: sirve para saber si hay cambios. */
  const [opened, setOpened] = useState<string | null>(null);
  const concept = useRef<ComponentRef<typeof TextInput>>(null);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  // Quien observa ni paga ni entra en el reparto: no se le pregunta, así que tampoco se le carga nada.
  const members = useMemo(
    () => (group ? sortMembers(activeMembers(group)).filter((m) => m.role !== 'observer') : []),
    [group],
  );
  const me = group ? myMember(group, session?.user.id ?? null) : null;
  const agreed = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m.default_basis_points ?? null])),
    [members],
  );
  const hasAgreed = members.reduce((a, m) => a + (m.default_basis_points ?? 0), 0) === 10000;

  // Gasto nuevo: pagas tú y se reparte entre todos (o con el reparto acordado del grupo).
  const initial = useMemo<ExpenseDraft | null>(() => {
    if (!group || expenseId) return null;
    const ids = members.map((m) => m.id);
    const kind: SplitKind = hasAgreed ? 'percent' : 'equal';
    return {
      description: carried?.description ?? '',
      amount: carried?.amount ?? '',
      category: null,
      payerId: me?.id ?? ids[0] ?? null,
      kind,
      participants: ids,
      values: defaultValues(kind, ids, { agreed }),
    };
  }, [group, expenseId, members, me?.id, agreed, hasAgreed, carried]);

  // Primer gasto en menos de 30 s (objetivo 4.5): se cronometra desde que se abre el formulario.
  useEffect(() => {
    if (!expenseId) analytics.startTimer('expense');
  }, [expenseId]);

  // Edición: se carga el gasto y se rellena el formulario con lo guardado.
  useEffect(() => {
    if (!expenseId) return;
    let alive = true;
    const show = (e: Expense | null) => {
      if (!alive) return;
      if (!e) return setNotice(t.groups.detail.notFound);
      const values: Record<string, string> = {};
      for (const s of e.shares) {
        if (e.split === 'percent') values[s.member_id] = formatBasisPoints(s.weight ?? 0);
        if (e.split === 'shares') values[s.member_id] = String(s.weight ?? 0);
        if (e.split === 'exact') values[s.member_id] = centsToInput(s.amount_cents);
      }
      const loaded: ExpenseDraft = {
        description: e.description,
        amount: centsToInput(e.amount_cents),
        category: e.category,
        payerId: e.payers[0]?.member_id ?? null,
        payerAmounts:
          e.payers.length > 1
            ? Object.fromEntries(e.payers.map((p) => [p.member_id, centsToInput(p.amount_cents)]))
            : null,
        kind: e.split,
        participants: e.shares.map((s) => s.member_id),
        values,
      };
      setDraft(loaded);
      setSavedShares(JSON.stringify(e.shares.map((x) => [x.member_id, x.amount_cents]).sort()));
      setOpened(
        JSON.stringify([
          loaded,
          formatDateEs(e.spent_at),
          (e.note ?? '').trim(),
          e.is_extraordinary,
          e.child_id ?? null,
        ]),
      );
      setDate(formatDateEs(e.spent_at));
      setNote(e.note ?? '');
      setExtraordinary(e.is_extraordinary);
      setPreapprovalId(e.preapproval_id);
      setRepeats(Boolean(e.recurring_id));
      setChildId(e.child_id ?? null);
      setSavedChildId(e.child_id ?? null);
      if (e.orig_currency && e.orig_amount_cents && e.fx_rate && e.fx_date)
        setFx({
          currency: e.orig_currency,
          amount: centsToInput(e.orig_amount_cents),
          rate: localizeDecimal(String(e.fx_rate)),
          date: e.fx_date,
          source: e.fx_source ?? 'manual',
        });
    };
    getExpense(expenseId)
      .then(show)
      .catch((e) => alive && setEditError(expenseErrorMessage(e)));
    return () => {
      alive = false;
    };
  }, [expenseId, again]);

  useEffect(() => {
    if (group?.requires_approval)
      void listPreapprovals(group.id)
        .then(setPreapprovals)
        .catch(() => undefined);
  }, [group?.id, group?.requires_approval]);

  useEffect(() => {
    if (group?.id)
      void listRules(group.id)
        .then(setRules)
        .catch(() => undefined);
  }, [group?.id]);

  // Para proponer el reparto de la última vez. Si no se puede leer, no se propone nada.
  useEffect(() => {
    if (!group?.id || expenseId) return;
    let alive = true;
    void listExpenses(group.id)
      .then((e) => alive && setPast(e))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [group?.id, expenseId]);

  useEffect(() => {
    if (!group?.id) return;
    void Promise.all([listChildren(group.id), listPresetRows(group.id)])
      .then(([c, rows]) => {
        setChildren(c);
        setPresets(groupPresets(rows));
      })
      .catch(() => undefined);
  }, [group?.id]);

  const draft = edited ?? initial;
  // El tipo de cambio no hace falta mirarlo: al cambiarlo cambia el importe.
  const now = JSON.stringify([draft, date, note.trim(), extraordinary, childId]);
  const written = Boolean(draft?.amount || draft?.description.trim() || note.trim() || scan || repeat || draft?.items);
  const guard = useLeaveGuard(editing ? (opened !== null && opened !== now) || Boolean(scan) : written);
  // En blanco aún no hay nada que guardar: abajo está la otra manera de apuntar, traerlo de tus movimientos.
  const door = SHOW_MOVEMENTS && !editing && !written && !tried && fx === null && !guard.ask;

  if (!loading && !group) {
    return <LoadState loading={false} error={error} onRetry={() => void reload()} backTo={`/grupos/${id}`} />;
  }
  if (group && !draft && editError) {
    const retry = () => {
      setEditError(null);
      setAgain((n) => n + 1);
    };
    return <LoadState loading={false} error={editError} onRetry={retry} backTo={`/grupos/${id}`} />;
  }
  if ((loading && !group) || (group && !draft && !notice)) {
    return (
      <Screen>
        <ScreenSkeleton circle={size} />
      </Screen>
    );
  }
  if (!group || !draft || !canWrite(me?.role, isGuest) || group.archived_at) {
    return (
      <Screen>
        {isGuest ? <GuestBanner /> : <Notice message={notice ?? t.groups.detail.readOnly} />}
        <Button label={t.common.back} variant="secondary" onPress={() => goBackOr(`/grupos/${id}`)} />
      </Screen>
    );
  }

  const f = t.expenses.form;
  const currency = group.currency;
  const result = computeDraft(draft, currency);
  const spentAt = parseDateEs(date);
  // En coparentalidad la otra parte tiene que saber qué acepta; en lo demás, el concepto puede esperar.
  const needsConcept = group.kind === 'coparentalidad';
  const descriptionError = needsConcept && tried && !draft.description.trim() ? f.errors.description : null;
  // La categoría que se propone por el concepto, si está activado en Ajustes.
  const suggestion = catSuggest.enabled ? suggestCategory(draft.description, catSuggest.memory) : null;
  // Lo que se repite necesita una sola persona que pague y no puede ser extraordinario: se dice, no se quita solo.
  const repeatBlocked = extraordinary ? 'extraordinary' : draft.payerAmounts ? 'payers' : null;
  const usable = preapprovals.filter((p) => p.status === 'approved' || (p.status === 'used' && p.id === preapprovalId));
  const update = (patch: Partial<ExpenseDraft>) => setDraft({ ...draft, ...patch });
  /** Un reparto ya hecho (el de la última vez, el pactado, el del dedo): sustituye a lo que hubiera escrito. */
  const putSplit = (split: Partial<ExpenseDraft>) => update({ items: null, hand: undefined, ...split });

  // Otra divisa: el importe del grupo sale del original por el tipo (mismo redondeo que el servidor).
  const fxOrig = fx ? parseAmount(fx.amount) : null;
  const fxRate = fx ? parseRate(fx.rate) : null;
  const fxGroupCents = fxOrig && fxOrig > 0 && fxRate ? toGroupCents(fxOrig, fxRate) : null;
  const centsText = (c: number | null) => (c === null ? '' : centsToInput(c));

  function changeFx(next: typeof fx) {
    setFx(next);
    if (!next) return;
    const o = parseAmount(next.amount);
    const r = parseRate(next.rate);
    update(typeAmount(draft!, centsText(o && o > 0 && r ? toGroupCents(o, r) : null)));
  }

  async function quoteFx(currency: string, base: NonNullable<typeof fx>) {
    setFxLoading(true);
    const q = await fetchEcbRate(currency, group!.currency, spentAt ?? isoDate());
    setFxLoading(false);
    const next = {
      ...base,
      currency,
      rate: q ? localizeDecimal(String(q.rate)) : '',
      date: q?.date ?? null,
      source: q ? ('ecb' as const) : ('manual' as const),
    };
    setFx(next);
    const o = parseAmount(next.amount);
    setDraft((prev) => ({
      ...(prev ?? draft!),
      ...typeAmount(prev ?? draft!, centsText(o && o > 0 && q ? toGroupCents(o, q.rate) : null)),
    }));
  }

  const writable = pick ? writableGroups(allGroups, userId, isGuest) : [];
  const origin: EntryFrom | 'group' = pick ? desde : desde === 'search' ? 'search' : 'group';
  const last =
    catSuggest.enabled && !editing
      ? lastSplitFor(
          past,
          draft.description,
          members.map((m) => m.id),
        )
      : null;

  /** Otro grupo, mismo gasto: se lleva el importe y el concepto. El reparto es de cada grupo. */
  function moveTo(groupId: string) {
    setChoosing(false);
    if (groupId === group!.id) return;
    const { amount, description } = draft!;
    guard.leave(() => openExpense(groupId, origin as EntryFrom, { amount, description }, 'replace'));
  }

  /** Desde fuera del grupo se termina en el grupo, donde el gasto se ve. */
  function finish() {
    if (userId) void lastGroup.set(userId, group!.id);
    guard.leave(() => {
      if (pick) router.replace({ pathname: '/grupos/[id]', params: { id: group!.id } });
      else goBackOr(`/grupos/${id}`);
    });
  }

  function onReceiptRead(next: ScannedReceipt, failed: boolean) {
    if (failed) return toast({ message: f.ocr.failed });
    const { totalCents, merchant, date: readDate } = next.parsed;
    const filled: string[] = [];
    // La lectura tarda: se rellena sobre lo que haya ahora, no sobre lo que había al elegir la foto.
    const amount = totalCents && fx === null;
    const named = merchant && !draft!.description.trim();
    if (amount) filled.push(f.ocr.parts.amount);
    if (named) filled.push(f.ocr.parts.description);
    if (readDate && readDate <= isoDate()) {
      setDate(formatDateEs(readDate));
      filled.push(f.ocr.parts.date);
    }
    setDraft((prev) => {
      const d = prev ?? initial!;
      return {
        ...d,
        ...(amount ? typeAmount(d, centsText(totalCents)) : {}),
        ...(named && !d.description.trim() ? { description: merchant } : {}),
      };
    });
    toast({ message: filled.length ? f.ocr.filled(filled.join(', ')) : f.ocr.nothing, duration: 6000 });
  }

  /** Lo que dice el tique pasa a ser la lista de cosas, que se puede corregir como si se hubiera escrito. */
  function splitLines() {
    const lines = scan?.parsed.lines ?? [];
    setItems(
      lines
        .filter((x) => x.amountCents > 0)
        .map((x) => newItem({ name: x.description, amount: centsToInput(x.amountCents) })),
    );
    setAdjusting(true);
  }

  /** El total sigue a las cosas mientras nadie haya escrito otro. */
  function setItems(items: SplitItem[]) {
    const before = itemsTotal(draft!.items ?? []);
    const sum = itemsTotal(items);
    const follows = fx === null && (!draft!.amount.trim() || (before > 0 && parseAmount(draft!.amount) === before));
    update({ items, kind: 'exact', hand: undefined, ...(follows ? { amount: sum ? centsToInput(sum) : '' } : {}) });
  }

  const defaults = () => ({ total: result.total, agreed });
  const way = draft.items ? 'items' : draft.kind;
  function setWay(next: SplitKind | 'items') {
    if (next === way) return;
    if (next === 'items') setItems([newItem()]);
    else update(freshSplit(next, draft!.participants, defaults()));
  }

  /** Entran o salen personas. Las cosas ya apuntadas se quedan; un reparto escrito empieza de nuevo. */
  function setPeople(next: string[]) {
    const participants = members.map((m) => m.id).filter((mid) => next.includes(mid));
    if (draft!.items) update({ participants });
    else update(freshSplit(draft!.kind, participants, defaults()));
  }
  const toggle = (mid: string) =>
    setPeople(
      draft!.participants.includes(mid) ? draft!.participants.filter((x) => x !== mid) : [...draft!.participants, mid],
    );

  const activeIds = new Set(members.map((m) => m.id));
  const presetLabel = (values: Record<string, number>) =>
    members
      .filter((m) => values[m.id])
      .map((m) => `${m.display_name} ${percentText(formatBasisPoints(values[m.id]))}`)
      .join(' · ');
  const presetUsable = (preset: SplitPreset | null) =>
    preset && Object.keys(preset.values).every((mid) => activeIds.has(mid)) ? preset : null;
  const suggested = presetUsable(presetFor(presets, draft.category, childId));

  /** Al elegir categoría o hijo en un gasto nuevo, se propone el reparto pactado (se puede cambiar). */
  function choose(category: string | null, child: string | null) {
    setChildId(child);
    const preset = presetUsable(presetFor(presets, category, child));
    // Lo que ya se ha repartido cosa a cosa no se pisa.
    if (preset && !editing && !draft!.items) {
      const participants = members.map((m) => m.id).filter((mid) => (preset.values[mid] ?? 0) > 0);
      setDraft({
        ...draft!,
        category,
        kind: 'percent',
        items: null,
        hand: undefined,
        participants,
        values: Object.fromEntries(participants.map((mid) => [mid, formatBasisPoints(preset.values[mid])])),
      });
      setAppliedPreset(presetLabel(preset.values));
    } else {
      update({ category });
      setAppliedPreset(null);
    }
  }

  const lastLabel = (x: LastSplit) =>
    x.kind === 'equal' && x.participants.length === members.length
      ? t.expenses.splitKinds.equal.toLocaleLowerCase()
      : x.participants
          .map((mid) => {
            const who = mid === me?.id ? t.groups.you : (members.find((m) => m.id === mid)?.display_name ?? '?');
            return x.kind === 'equal'
              ? who
              : `${who} ${x.kind === 'percent' ? percentText(x.values[mid]) : x.values[mid]}`;
          })
          .join(' · ');

  function applySuggested() {
    if (!suggested) return;
    const participants = members.map((m) => m.id).filter((mid) => (suggested.values[mid] ?? 0) > 0);
    putSplit({
      kind: 'percent',
      participants,
      values: Object.fromEntries(participants.map((mid) => [mid, formatBasisPoints(suggested.values[mid])])),
    });
    setAppliedPreset(presetLabel(suggested.values));
  }

  const suggestedMatches =
    suggested &&
    !draft.items &&
    draft.kind === 'percent' &&
    draft.participants.length === Object.values(suggested.values).filter((v) => v > 0).length &&
    draft.participants.every((mid) => draft.values[mid] === formatBasisPoints(suggested.values[mid] ?? 0));

  const nameOf = (mid: string) => members.find((m) => m.id === mid)?.display_name ?? '?';

  /** Fuera ya del formulario: un toque para arrepentirse, mientras se ve el resultado. */
  function offerUndo(saved: Saved, message: string) {
    toast({
      message,
      duration: 8000,
      action: {
        label: t.common.undo,
        onPress: () =>
          undoSaved(saved)
            .then(() => {
              toast({ message: f.savedUndo.done });
              refreshVisible();
            })
            .catch((e) =>
              toast({ message: 'queued' in saved ? f.savedUndo.late : expenseErrorMessage(e), duration: 6000 }),
            ),
      },
    });
  }

  async function save() {
    setTried(true);
    setNotice(null);
    const description =
      draft!.description.trim() || (needsConcept ? '' : draft!.category ? categoryLabel(draft!.category) : f.noConcept);
    if (!description || result.error || !result.total || !spentAt) return;
    if (fx && (!fxOrig || !fxRate || fxGroupCents !== result.total)) return setNotice(f.fx.invalid);
    if (repeat && repeatBlocked) return setNotice(t.expenses.repeat.blocked[repeatBlocked]);
    setSaving(true);
    const changed = savedShares !== JSON.stringify(result.shares.map((x) => [x.member_id, x.amount_cents]).sort());
    const plain = draft!.items || (editing && changed) ? withoutBreakdown(note) : note.trim();
    const told =
      draft!.items && !quiet ? withBreakdown(plain, draft!.items, draft!.participants, nameOf, currency) : plain;
    const input = {
      groupId: group!.id,
      expenseId: expenseId ?? null,
      description,
      amountCents: result.total,
      payers: result.payers,
      shares: result.shares,
      split: draft!.kind,
      category: draft!.category,
      spentAt,
      note: told || null,
      isExtraordinary: extraordinary,
      preapprovalId: extraordinary ? preapprovalId : null,
      foreign:
        fx && fxOrig && fxRate
          ? {
              amountCents: fxOrig,
              currency: fx.currency,
              rate: fxRate,
              // El tipo nunca puede ser posterior al gasto; si se escribió a mano, es el del día del gasto.
              date: fx.source === 'ecb' && fx.date ? fx.date : spentAt,
              source: fx.source,
            }
          : null,
      repeat: repeat ? { frequency: repeat, childId } : null,
    };
    // Mismo contenido = misma clave: un doble toque o un reintento tras un corte no duplica el gasto.
    const fingerprint = JSON.stringify(input);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: Crypto.randomUUID() };
    }
    try {
      const savedId = await saveExpense({ ...input, clientKey: attempt.current.key });
      void catSuggest.learn(input.description, input.category ?? null);
      let photoLost = false;
      if (scan && photo.attach && savedId) {
        // La foto solo sale del dispositivo si la persona la deja adjunta; si falla, el gasto ya está guardado.
        try {
          const body = await (await fetch(scan.uri)).arrayBuffer();
          await uploadReceipt({
            groupId: group!.id,
            expenseId: savedId,
            name: Crypto.randomUUID(),
            body,
            mime: scan.mime,
          });
        } catch {
          photoLost = true;
        }
      }
      if (childId !== savedChildId && !repeat) {
        // El hijo va aparte; si falla, el gasto ya está guardado y se puede asignar desde el detalle.
        await assignChild(savedId ?? expenseId!, childId).catch(() => undefined);
      }
      if (!expenseId) {
        const duration = analytics.stopTimer('expense');
        const payers = result.payers.length > 1 ? 'many' : 'one';
        analytics
          .isFirst('expense_created')
          .then((first) =>
            track('expense_created', { first, split: draft!.kind, payers, source: 'manual', from: origin, duration }),
          )
          .catch(() => undefined);
        const waits = !auto && (group!.members ?? []).some((m) => m.id !== me?.id && !m.left_at && m.user_id);
        offerUndo(
          { id: savedId, repeats: Boolean(repeat) },
          photoLost ? f.ocr.attachFailed : waits ? f.savedUndo.waits : f.savedUndo.counts,
        );
      } else if (photoLost) toast({ message: f.ocr.attachFailed, duration: 6000 });
      finish();
    } catch (e) {
      if (isNetworkError(e) && userId) {
        if (expenseId) {
          setNotice(t.expenses.outbox.editOffline);
        } else {
          // Sin conexión: se guarda en el móvil con la misma clave y se envía solo después.
          await queueExpense(userId, { ...input, clientKey: attempt.current.key });
          void catSuggest.learn(input.description, input.category ?? null);
          // La cola lleva el gasto, no la foto ni el hijo: se dice, no se pierden en silencio.
          const [noPhoto, noChild] = [Boolean(scan && photo.attach), Boolean(childId && !repeat)];
          const s = f.savedUndo;
          const lost = noPhoto && noChild ? s.both : noPhoto ? s.photo : noChild ? s.child : null;
          offerUndo(
            { queued: attempt.current.key },
            [f.savedUndo.queued, lost ? s.lost(lost) : null].filter(Boolean).join(' '),
          );
          finish();
        }
      } else setNotice(expenseErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  // Con el dedo en la línea, todo lo que se lee va con él; se guarda al soltar.
  const at = (bp: number) =>
    result.split && me ? computeDraft({ ...draft, ...dragSplit(draft, result.split, me.id, bp) }, currency) : result;
  const shown = live === null ? result : at(live);
  const effect = myBalanceEffect(shown, me?.id);
  const label = (mid: string) => (mid === me?.id ? t.groups.you : nameOf(mid));
  const mode = result.total
    ? t.expenses.rules.preview(
        t.expenses.detail.modes[
          extraordinary && preapprovalId
            ? 'preapproved'
            : expectedMode(rulesInForce(rules, agreement), draft.category, result.total, auto)
        ],
      )
    : null;
  // Lo que falta por corregir no puede quedar escondido.
  const more = details || (tried && !spentAt);
  const adjust = adjusting ?? (wide || editing);
  const others = draft.participants.filter((x) => x !== me?.id);
  // Se reparte con el dedo si hay con quién. Con los importes ocultos, el corte también lo está.
  const dial =
    adjust && !draft.items && !hidden && others.length > 0 && Boolean(me && draft.participants.includes(me.id));
  const agreedMine = hasAgreed ? (me?.default_basis_points ?? 0) : 0;
  const marks = [...new Set([evenShare(draft.participants.length), 5000, agreedMine])].filter(
    (x) => x > 0 && x < 10000,
  );
  const myShare = me ? (result.split?.[me.id] ?? 0) : 0;
  const faces = members.map((m) => ({
    id: m.id,
    name: label(m.id),
    initial: m.display_name.trim().charAt(0).toUpperCase() || '?',
  }));
  const everyone = draft.participants.length === members.length;
  const math = splitMath(shown);
  const cents = math?.extra.length ? f.math.cents(math.extra.map(label)) : null;
  const total = result.total ? formatCents(result.total, currency) : '';
  const formula =
    !shown.split || !shown.total
      ? null
      : !math
        ? f.math.fixed(total)
        : math.each !== null
          ? cents
            ? f.math.even(total, math.people, formatCents(math.each, currency), cents)
            : f.math.exact(total, math.people, formatCents(math.each, currency))
          : (cents ?? f.math.weighted);
  const dayBefore = new Date();
  dayBefore.setDate(dayBefore.getDate() - 1);
  const days = [
    { value: formatDateEs(isoDate()), label: f.today },
    { value: formatDateEs(isoDate(dayBefore)), label: f.yesterday },
  ];
  const folded = [
    days.find((d) => d.value === date)?.label ?? date,
    repeat ? t.expenses.repeat.every[repeat] : null,
    fx?.currency,
    extraordinary ? f.extraordinary : null,
    note.trim() ? note.trim() : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen
      wide
      pinned
      title={editing ? f.titleEdit : f.titleNew}
      dock={
        door ? (
          <MovementsDoor group={group.id} />
        ) : (
          (guard.ask ?? (
            <View style={styles.dock}>
              {/* Lo que va a pasar con tu saldo, o lo que falta para poder guardar: justo encima del botón que lo hace. */}
              {result.total && result.error ? (
                <Text variant="caption" tone="danger" style={styles.center} accessibilityLiveRegion="polite">
                  {result.error}
                </Text>
              ) : effect !== null ? (
                <Text variant="caption" style={styles.center} accessibilityLiveRegion="polite">
                  {effect > 0
                    ? f.effectOwed(formatCents(effect, currency))
                    : effect < 0
                      ? f.effectOwe(formatCents(-effect, currency))
                      : f.effectNone}
                </Text>
              ) : null}
              <Button
                label={editing ? f.saveEdit : repeat ? t.expenses.repeat.save[repeat] : f.save}
                loading={saving}
                disabled={Boolean(result.error) && tried}
                onPress={save}
              />
            </View>
          ))
        )
      }>
      <Stack.Screen options={{ title: editing ? f.titleEdit : f.titleNew }} />
      <Columns
        lead={
          <View style={short ? styles.tight : styles.loose}>
            {pick && writable.length > 1 ? (
              <View>
                <ListRow
                  icon="grupo"
                  label={group.name}
                  hint={f.changeGroup}
                  expanded={choosing}
                  onPress={() => setChoosing(!choosing)}
                />
                {choosing ? (
                  <ChipGroup
                    label={f.whichGroup}
                    options={writable.map((g) => ({ value: g.id, label: g.name }))}
                    value={group.id}
                    onChange={moveTo}
                  />
                ) : null}
              </View>
            ) : pick ? (
              <Text tone="muted">{group.name}</Text>
            ) : null}
            <View>
              <TextField
                label={f.amount}
                hideLabel
                placeholder={f.amountPlaceholder}
                keyboardType="decimal-pad"
                inputMode="decimal"
                value={draft.amount}
                onChangeText={(amount) => update(typeAmount(draft, amount))}
                returnKeyType="next"
                onSubmitEditing={() => concept.current?.focus()}
                error={tried && result.total === null ? f.errors.amount : null}
                style={[styles.bare, styles.amount, short ? styles.amountShort : null]}
                // Con otra divisa el importe del grupo se calcula: no se escribe a mano.
                editable={fx === null}
                autoFocus={!editing}
                accessory={
                  <Text style={styles.symbol} tone="muted" aria-hidden>
                    {formatCents(0, currency).replace(/[\d.,\s]/g, '')}
                  </Text>
                }
              />
              <TextField
                ref={concept}
                label={f.description}
                returnKeyType="done"
                onSubmitEditing={() => void save()}
                accessory={<ReceiptButton photo={photo} onRead={onReceiptRead} />}
                hideLabel
                placeholder={needsConcept ? f.descriptionPlaceholder : f.descriptionOptional}
                value={draft.description}
                onChangeText={(description) => update({ description })}
                maxLength={120}
                error={descriptionError}
                style={[styles.bare, styles.concept, short ? styles.conceptShort : null]}
              />
            </View>
            <ReceiptPanel photo={photo} onRead={onReceiptRead} onLines={editing ? undefined : splitLines} />
            <CategoryChips
              value={draft.category}
              hint={
                suggestion
                  ? {
                      category: suggestion.category,
                      why:
                        suggestion.reason === 'memory'
                          ? f.suggest.memory(suggestion.word, categoryLabel(suggestion.category))
                          : f.suggest.keyword(suggestion.word),
                    }
                  : null
              }
              onChange={(category) => choose(category, childId)}
            />
            {children.some((c) => !c.archived_at || c.id === childId) ? (
              <ChipGroup
                label={t.planning.children.label}
                options={[
                  { value: '', label: t.planning.children.nobody },
                  ...children
                    .filter((c) => !c.archived_at || c.id === childId)
                    .map((c) => ({ value: c.id, label: c.name })),
                ]}
                value={childId ?? ''}
                onChange={(v) => choose(draft.category, v || null)}
              />
            ) : null}

            {members.length > 1 ? (
              <View style={styles.who}>
                {draft.payerAmounts ? (
                  <Section label={f.paidBy}>
                    {members.map((m) => (
                      <View key={m.id} style={styles.row}>
                        <Text style={styles.flex} numberOfLines={1}>
                          {m.display_name}
                        </Text>
                        <TextField
                          label={f.paidAmount(m.display_name)}
                          hideLabel
                          value={draft.payerAmounts?.[m.id] ?? ''}
                          onChangeText={(v) => update({ payerAmounts: { ...draft.payerAmounts, [m.id]: v } })}
                          keyboardType="decimal-pad"
                          placeholder={centsToInput(0)}
                          style={styles.valueInput}
                        />
                      </View>
                    ))}
                    <Button label={f.onePayer} variant="ghost" onPress={() => update({ payerAmounts: null })} />
                  </Section>
                ) : (
                  <PeoplePicker
                    one
                    label={f.paidBySection}
                    people={faces}
                    chosen={draft.payerId ? [draft.payerId] : []}
                    onPress={(payerId) => update({ payerId })}
                    action={{
                      label: f.severalPayers,
                      onPress: () =>
                        update({
                          payerAmounts: Object.fromEntries(
                            members.map((m) => [m.id, m.id === draft.payerId && draft.amount ? draft.amount : '']),
                          ),
                        }),
                    }}
                  />
                )}
                <PeoplePicker
                  label={f.forWho}
                  count={f.forCount(draft.participants.length, members.length)}
                  people={faces}
                  chosen={draft.participants}
                  onPress={toggle}
                  action={{
                    label: everyone ? f.pickNone : f.pickAll,
                    onPress: () => setPeople(everyone ? [] : members.map((m) => m.id)),
                  }}
                />
              </View>
            ) : null}
          </View>
        }>
        {editing ? (
          <Notice tone="info" message={repeats ? `${f.editWarning} ${t.expenses.repeat.editNote}` : f.editWarning} />
        ) : null}
        <Notice message={notice} />
        {last && !suggested && !draft.items && !sameSplit(last, draft) ? (
          <View style={styles.row}>
            <Text variant="caption" tone="muted" style={styles.flex}>
              {f.lastTime(draft.description.trim(), lastLabel(last))}
            </Text>
            <Button label={f.suggest.use} variant="ghost" onPress={() => putSplit({ ...last })} />
          </View>
        ) : null}
        {appliedPreset && suggestedMatches ? (
          <Text variant="caption" tone="primary" accessibilityLiveRegion="polite">
            {t.planning.presets.applied(appliedPreset)}
          </Text>
        ) : suggested && !suggestedMatches ? (
          <View style={styles.row}>
            <Text variant="caption" tone="muted" style={styles.flex}>
              {t.planning.presets.apply(presetLabel(suggested.values))}
            </Text>
            <Button label={t.planning.presets.applyButton} variant="ghost" onPress={applySuggested} />
          </View>
        ) : null}

        {members.length > 1 ? (
          <View>
            <SplitDoor
              open={adjust}
              onPress={() => setAdjusting(!adjust)}
              how={result.total && result.error ? f.unfinished : f.summary[way]}
              fraction={hidden || !result.split ? 0.5 : shareFraction(myShare, result.total ?? 0)}
              mine={{ label: t.circle.part, amount: money(result.split ? myShare : 0, currency) }}
              rest={{
                label: others.length === 1 ? label(others[0]) : t.circle.rest(others.length),
                amount: money(result.split ? (result.total ?? 0) - myShare : 0, currency),
              }}
              bars={!dial && !(result.total && result.error)}
            />
            {adjust ? (
              <View style={styles.adjust}>
                {dial && me ? (
                  <View style={styles.circle}>
                    <SplitDial
                      size={size}
                      mine={result.error ? 0 : myShare}
                      total={result.error ? 0 : (result.total ?? 0)}
                      restLabel={others.length === 1 ? label(others[0]) : t.circle.rest(others.length)}
                      currency={currency as CurrencyCode}
                      enabled={!result.error && Boolean(result.total)}
                      marks={marks}
                      preview={(bp) => at(bp).split?.[me.id] ?? 0}
                      live={live}
                      onLive={setLive}
                      onSplit={(bp) => putSplit(dragSplit(draft, result.split!, me.id, bp))}
                    />
                  </View>
                ) : null}
                <ChipGroup
                  options={WAYS.map((w) => ({ value: w, label: f.ways[w] }))}
                  label={f.splitHow}
                  value={way}
                  onChange={setWay}
                />
                {draft.kind === 'percent' && !draft.items && hasAgreed && !suggested ? (
                  <Text variant="caption" tone="muted">
                    {f.agreed}
                  </Text>
                ) : null}
                {(way === 'percent' || way === 'exact') && draft.participants.length > 1 ? (
                  <Text variant="caption" tone="muted">
                    {f.restMoves}
                  </Text>
                ) : null}
                {draft.items ? (
                  <ItemsEditor
                    items={draft.items}
                    people={faces.filter((p) => draft.participants.includes(p.id))}
                    total={result.total}
                    currency={currency}
                    onChange={setItems}
                    onUseSum={fx ? undefined : () => update({ amount: centsToInput(itemsTotal(draft.items ?? [])) })}
                    noted={!quiet}
                  />
                ) : null}
                <View>
                  {members
                    .filter((m) => draft.participants.includes(m.id))
                    .map((m) => {
                      const share = shown.split?.[m.id];
                      return (
                        <Fragment key={m.id}>
                          <Rule />
                          <View style={styles.person}>
                            <Text style={styles.flex} numberOfLines={1}>
                              {label(m.id)}
                            </Text>
                            {way !== 'equal' && way !== 'items' ? (
                              <TextField
                                label={f.perPersonLabel(m.display_name)}
                                hideLabel
                                value={draft.values[m.id] ?? ''}
                                onChangeText={(v) => update(typeShare(draft, m.id, v))}
                                keyboardType={draft.kind === 'shares' ? 'number-pad' : 'decimal-pad'}
                                selectTextOnFocus
                                style={styles.valueInput}
                              />
                            ) : null}
                            <Text variant="amount" style={styles.result}>
                              {share !== undefined ? formatCents(share, currency) : '—'}
                            </Text>
                          </View>
                        </Fragment>
                      );
                    })}
                  <Rule />
                </View>
                {formula ? (
                  // La cuenta, a la vista: nadie tiene que fiarse de quién pone el céntimo.
                  <Text variant="caption" tone="muted" style={styles.figures}>
                    {formula}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        <View>
          <Rule />
          <ListRow
            icon="evento"
            label={f.fold}
            hint={more ? undefined : folded}
            expanded={more}
            onPress={() => setDetails(!more)}
          />
          {more ? (
            <View style={styles.block}>
              <View style={styles.gap}>
                <ChipGroup label={f.date} options={days} value={date} onChange={setDate} />
                <TextField
                  label={f.date}
                  hideLabel
                  placeholder={f.datePlaceholder}
                  value={date}
                  onChangeText={setDate}
                  keyboardType="numbers-and-punctuation"
                  error={tried && !spentAt ? f.dateInvalid : null}
                />
              </View>
              {editing ? null : (
                <View>
                  <ListRow
                    icon="recurrente"
                    label={t.expenses.repeat.toggle}
                    hint={repeatBlocked ? t.expenses.repeat.blocked[repeatBlocked] : t.expenses.repeat.toggleHint}
                    value={repeat !== null}
                    // Encendido se puede apagar siempre, aunque ahora no valga.
                    disabled={repeatBlocked !== null && repeat === null}
                    onValueChange={(on) => setRepeat(on ? 'monthly' : null)}
                  />
                  {repeat && !repeatBlocked ? (
                    <RepeatChoice
                      frequency={repeat}
                      onChange={setRepeat}
                      spentAt={spentAt}
                      fraction={result.total && !result.error ? shareFraction(myShare, result.total) : 0.5}
                      autoAccept={auto}
                      converted={fx && result.total ? formatCents(result.total, currency) : null}
                    />
                  ) : null}
                </View>
              )}
              <Checkbox
                label={f.fx.toggle}
                checked={fx !== null}
                onChange={(on) => {
                  if (!on) return changeFx(null);
                  const currency = CURRENCIES.find((c) => c !== group.currency) ?? 'USD';
                  const base = { currency, amount: '', rate: '', date: null, source: 'manual' as const };
                  setFx(base);
                  void quoteFx(currency, base);
                }}
              />
              {fx ? (
                <View style={styles.gap}>
                  <ChipGroup
                    label={f.fx.currency}
                    options={CURRENCIES.filter((c) => c !== group.currency).map((c) => ({ value: c, label: c }))}
                    value={fx.currency}
                    onChange={(c) => void quoteFx(c, fx)}
                  />
                  <TextField
                    label={f.fx.amount(fx.currency)}
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    value={fx.amount}
                    onChangeText={(amount) => changeFx({ ...fx, amount })}
                  />
                  <TextField
                    label={f.fx.rate(fx.currency, group.currency)}
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    value={fx.rate}
                    onChangeText={(rate) => changeFx({ ...fx, rate, source: 'manual', date: null })}
                    hint={
                      fxLoading
                        ? f.fx.loading
                        : fx.source === 'ecb' && fx.date
                          ? f.fx.ecb(formatDateEs(fx.date))
                          : f.fx.manual
                    }
                  />
                  {fxGroupCents ? (
                    <Text variant="bodyStrong">{f.fx.result(formatCents(fxGroupCents, currency))}</Text>
                  ) : null}
                </View>
              ) : null}
              {group.requires_approval ? (
                <View style={styles.gap}>
                  <Checkbox label={f.extraordinary} checked={extraordinary} onChange={setExtraordinary} />
                  <Text variant="caption" tone="muted">
                    {f.extraordinaryHint}
                  </Text>
                  {extraordinary ? (
                    usable.length > 0 ? (
                      <ChipGroup
                        label={f.preapproval}
                        options={usable.map((p) => ({
                          value: p.id,
                          label: `${p.description} · ${t.expenses.preapprovals.upTo(formatCents(p.max_amount_cents, currency))}`,
                        }))}
                        value={preapprovalId ?? ''}
                        onChange={setPreapprovalId}
                      />
                    ) : (
                      <Notice tone="info" message={f.noPreapprovals} />
                    )
                  ) : null}
                </View>
              ) : null}

              {quiet ? (
                <Text variant="caption" tone="muted">
                  {t.safety.noMessagesNote}
                </Text>
              ) : (
                <TextField
                  label={f.note}
                  placeholder={f.notePlaceholder}
                  value={note}
                  onChangeText={setNote}
                  maxLength={NOTE_MAX}
                  multiline
                />
              )}
            </View>
          ) : null}
          <Rule />
        </View>

        <Text variant="caption" tone="muted">
          {[mode, auto ? f.autoNote : f.approvalNote].filter(Boolean).join(' ')}
        </Text>
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dock: { gap: space.sm },
  center: { textAlign: 'center' },
  circle: { alignItems: 'center' },
  // Importe y concepto no son campos de un formulario: son el titular del gasto que se está escribiendo.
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
  },
  // En un móvil bajo, «Para quién» tiene que verse sin deslizar.
  amountShort: { fontSize: 44, lineHeight: 50, minHeight: 52, paddingVertical: 0, letterSpacing: -1.8 },
  conceptShort: { fontSize: 20, lineHeight: 26, minHeight: 48, paddingVertical: 0 },
  tight: { gap: space.sm },
  loose: { gap: space.xl },
  symbol: { fontFamily: fonts.semibold, fontSize: 36, lineHeight: 44 },
  concept: {
    fontFamily: fonts.semibold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.6,
    minHeight: 56,
    paddingRight: 56,
  },
  who: { gap: space.sm },
  adjust: { gap: space.lg, paddingTop: space.xl },
  figures: { fontVariant: ['tabular-nums'] },
  gap: { gap: space.md },
  block: { gap: space.lg, paddingVertical: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64 },
  flex: { flex: 1 },
  valueInput: { width: 88, textAlign: 'right' },
  result: { minWidth: 84, textAlign: 'right' },
});
