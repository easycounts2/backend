import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { GuestBanner } from '@/components/GuestBanner';
import { shareFraction, useMarkSize } from '@/components/brand';
import { CategoryIcon } from '@/components/CategoryIcon';
import { LoadState } from '@/components/LoadState';
import { DOOR_SPACE, MovementsDoor } from '@/components/MovementsDoor';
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
import { CATEGORY_IDS, categoryLabel } from '@/features/expenses/categories';
import { RepeatChoice } from '@/features/expenses/RepeatChoice';
import { ocrAvailable } from '@/features/expenses/ocr';
import { isNetworkError } from '@/features/expenses/outbox';
import { itemizedSplit, type LineAssignment } from '@/features/expenses/receipt';
import { ReceiptLines, ReceiptReadButton, type ScannedReceipt } from '@/features/expenses/ReceiptScan';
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
  myBalanceEffect,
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
import { ExpenseMark } from '@/features/ledger/ExpenseMark';
import { SplitDial } from '@/features/ledger/SplitDial';
import { useNoMessages } from '@/features/safety/api';
import { percentText, t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { useLeaveGuard } from '@/lib/useLeaveGuard';
import { analytics, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { fonts, radius, space, touchTarget, useTheme } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

const KINDS: SplitKind[] = ['equal', 'percent', 'exact', 'shares'];

/** Al cambiar de grupo cambian las personas y el reparto: es otro formulario, con lo ya escrito. */
export default function ExpenseFormScreen() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId?: string }>();
  return <ExpenseForm key={`${id}:${expenseId ?? ''}`} />;
}

function ExpenseForm() {
  const { id, expenseId, desde } = useLocalSearchParams<{ id: string; expenseId?: string; desde?: EntryFrom }>();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const { colors } = useTheme();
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
  const [live, setLive] = useState<number | null>(null);
  const size = Math.min(useMarkSize(470), 288);
  /** Pagado en otra divisa: importe y tipo como texto, fecha y origen del tipo. null = divisa del grupo. */
  const [fx, setFx] = useState<{
    currency: string;
    amount: string;
    rate: string;
    date: string | null;
    source: 'ecb' | 'manual';
  } | null>(null);
  const [fxLoading, setFxLoading] = useState(false);
  /** Recibo leído en el dispositivo: líneas, a quién va cada una y si se adjunta la foto al guardar. */
  const [scan, setScan] = useState<ScannedReceipt | null>(null);
  const [lineAssign, setLineAssign] = useState<LineAssignment>({});
  const [attachScan, setAttachScan] = useState(true);
  /** Lo guardado al abrir para editar: sirve para saber si hay cambios. */
  const [opened, setOpened] = useState<string | null>(null);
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
  const written = Boolean(draft?.amount || draft?.description.trim() || note.trim() || scan || repeat);
  const guard = useLeaveGuard(editing ? opened !== null && opened !== now : written);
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
  // Sugerencia solo si aún no hay categoría elegida y está activada en Ajustes.
  const suggestion =
    catSuggest.enabled && !draft.category ? suggestCategory(draft.description, catSuggest.memory) : null;
  // Lo que se repite necesita una sola persona que pague y no puede ser extraordinario: se dice, no se quita solo.
  const repeatBlocked = extraordinary ? 'extraordinary' : draft.payerAmounts ? 'payers' : null;
  const usable = preapprovals.filter((p) => p.status === 'approved' || (p.status === 'used' && p.id === preapprovalId));
  const update = (patch: Partial<ExpenseDraft>) => setDraft({ ...draft, ...patch });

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
    update({ amount: centsText(o && o > 0 && r ? toGroupCents(o, r) : null) });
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
      amount: centsText(o && o > 0 && q ? toGroupCents(o, q.rate) : null),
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

  function onReceiptRead(next: ScannedReceipt | null, failed: boolean) {
    setScan(next);
    setLineAssign({});
    setAttachScan(true);
    if (!next || failed) return toast({ message: f.ocr.failed });
    const { totalCents, merchant, date: readDate } = next.parsed;
    const patch: Partial<ExpenseDraft> = {};
    const filled: string[] = [];
    if (totalCents && fx === null) {
      patch.amount = centsText(totalCents);
      filled.push(f.ocr.parts.amount);
    }
    if (merchant && !draft!.description.trim()) {
      patch.description = merchant;
      filled.push(f.ocr.parts.description);
    }
    if (readDate && readDate <= isoDate()) {
      setDate(formatDateEs(readDate));
      filled.push(f.ocr.parts.date);
    }
    update(patch);
    toast({ message: totalCents ? f.ocr.filled(filled.join(', ')) : f.ocr.nothing, duration: 6000 });
  }

  function applyLines() {
    if (!scan || !result.total) return toast({ message: f.errors.amount });
    const split = itemizedSplit(result.total, scan.parsed.lines, lineAssign, draft!.participants);
    if (!split) return toast({ message: f.ocr.overTotal });
    update({
      kind: 'exact',
      values: Object.fromEntries(draft!.participants.map((mid) => [mid, centsText(split[mid])])),
    });
    toast({ message: f.ocr.applied });
  }

  function setKind(kind: SplitKind) {
    update({ kind, values: defaultValues(kind, draft!.participants, { total: result.total, agreed }) });
  }

  function toggle(memberId: string, on: boolean) {
    const ordered = members.map((m) => m.id);
    const participants = ordered.filter((mid) => (mid === memberId ? on : draft!.participants.includes(mid)));
    update({ participants, values: defaultValues(draft!.kind, participants, { total: result.total, agreed }) });
  }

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
    if (preset && !editing) {
      const participants = members.map((m) => m.id).filter((mid) => (preset.values[mid] ?? 0) > 0);
      setDraft({
        ...draft!,
        category,
        kind: 'percent',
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
    update({
      kind: 'percent',
      participants,
      values: Object.fromEntries(participants.map((mid) => [mid, formatBasisPoints(suggested.values[mid])])),
    });
    setAppliedPreset(presetLabel(suggested.values));
  }

  const suggestedMatches =
    suggested &&
    draft.kind === 'percent' &&
    draft.participants.length === Object.values(suggested.values).filter((v) => v > 0).length &&
    draft.participants.every((mid) => draft.values[mid] === formatBasisPoints(suggested.values[mid] ?? 0));

  async function save() {
    setTried(true);
    setNotice(null);
    const description =
      draft!.description.trim() || (needsConcept ? '' : draft!.category ? categoryLabel(draft!.category) : f.noConcept);
    if (!description || result.error || !result.total || !spentAt) return;
    if (fx && (!fxOrig || !fxRate || fxGroupCents !== result.total)) return setNotice(f.fx.invalid);
    if (repeat && repeatBlocked) return setNotice(t.expenses.repeat.blocked[repeatBlocked]);
    setSaving(true);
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
      note: note.trim() || null,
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
      if (scan && attachScan && savedId) {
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
          toast({ message: f.ocr.attachFailed, duration: 6000 });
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
      }
      finish();
    } catch (e) {
      if (isNetworkError(e) && userId) {
        if (expenseId) {
          setNotice(t.expenses.outbox.editOffline);
        } else {
          // Sin conexión: se guarda en el móvil con la misma clave y se envía solo después.
          await queueExpense(userId, { ...input, clientKey: attempt.current.key });
          void catSuggest.learn(input.description, input.category ?? null);
          toast({ message: t.expenses.outbox.queued, duration: 6000 });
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
  const effect = myBalanceEffect(live === null ? result : at(live), me?.id);
  const label = (mid: string) =>
    mid === me?.id ? t.groups.you : (members.find((m) => m.id === mid)?.display_name ?? '?');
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
  const more = details || editing || Boolean(fx) || Boolean(group.requires_approval) || (tried && !spentAt);
  const others = draft.participants.filter((x) => x !== me?.id);
  // Se reparte con el dedo si hay con quién. Con los importes ocultos, el corte también lo está.
  const dial = !hidden && others.length > 0 && Boolean(me && draft.participants.includes(me.id));
  const agreedMine = hasAgreed ? (me?.default_basis_points ?? 0) : 0;
  const marks = [...new Set([evenShare(draft.participants.length), 5000, agreedMine])].filter(
    (x) => x > 0 && x < 10000,
  );
  const myShare = me ? (result.split?.[me.id] ?? 0) : 0;

  const form = (
    <Screen
      wide
      pinned
      title={editing ? f.titleEdit : f.titleNew}
      dock={
        door
          ? undefined
          : (guard.ask ?? (
              <View style={styles.dock}>
                {/* Lo que va a pasar con tu saldo, justo encima del botón que lo hace. */}
                {effect !== null ? (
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
      }>
      <Stack.Screen options={{ title: editing ? f.titleEdit : f.titleNew }} />
      <Columns
        lead={
          <>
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
                onChangeText={(amount) => update({ amount })}
                error={tried && result.total === null ? f.errors.amount : null}
                style={[styles.bare, styles.amount]}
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
                label={f.description}
                hideLabel
                placeholder={needsConcept ? f.descriptionPlaceholder : f.descriptionOptional}
                value={draft.description}
                onChangeText={(description) => update({ description })}
                maxLength={120}
                error={descriptionError}
                style={[styles.bare, styles.concept]}
              />
            </View>
            {/* Reparto vivo: el corte se mueve con cada cifra, con el área exacta de tu parte. */}
            <View style={styles.circle}>
              {dial && me ? (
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
                  onSplit={(bp) => update(dragSplit(draft, result.split!, me.id, bp))}
                />
              ) : (
                <ExpenseMark
                  size={size}
                  mine={result.error ? 0 : myShare}
                  total={result.error ? 0 : (result.total ?? 0)}
                  others={others.length}
                  currency={currency as CurrencyCode}
                  status="pending"
                />
              )}
            </View>
            {result.total && result.error ? (
              <Text variant="bodyStrong" tone="danger" style={styles.center} accessibilityLiveRegion="polite">
                {result.error}
              </Text>
            ) : null}
          </>
        }>
        {editing ? (
          <Notice tone="info" message={repeats ? `${f.editWarning} ${t.expenses.repeat.editNote}` : f.editWarning} />
        ) : null}
        <Notice message={notice} />
        {suggestion ? (
          <View style={styles.suggest}>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{f.suggest.question(categoryLabel(suggestion.category))}</Text>
              <Text variant="caption" tone="muted">
                {suggestion.reason === 'memory'
                  ? f.suggest.memory(suggestion.word, categoryLabel(suggestion.category))
                  : f.suggest.keyword(suggestion.word)}
              </Text>
            </View>
            <Button label={f.suggest.use} variant="secondary" onPress={() => choose(suggestion.category, childId)} />
          </View>
        ) : null}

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
          <>
            <ChipGroup
              label={f.paidBy}
              options={members.map((m) => ({ value: m.id, label: label(m.id) }))}
              value={draft.payerId ?? ''}
              onChange={(payerId) => update({ payerId })}
            />
            {members.length > 1 ? (
              <Button
                label={f.severalPayers}
                variant="ghost"
                onPress={() =>
                  update({
                    payerAmounts: Object.fromEntries(
                      members.map((m) => [m.id, m.id === draft.payerId && draft.amount ? draft.amount : '']),
                    ),
                  })
                }
              />
            ) : null}
          </>
        )}

        <Section label={f.split}>
          <View style={styles.how}>
            <ChipGroup
              options={KINDS.map((k) => ({ value: k, label: t.expenses.splitKinds[k] }))}
              label={f.splitHow}
              value={draft.kind}
              onChange={setKind}
            />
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
            {last && !suggested && !sameSplit(last, draft) ? (
              <View style={styles.row}>
                <Text variant="caption" tone="muted" style={styles.flex}>
                  {f.lastTime(draft.description.trim(), lastLabel(last))}
                </Text>
                <Button label={f.suggest.use} variant="ghost" onPress={() => update(last)} />
              </View>
            ) : null}
            {draft.kind === 'percent' && hasAgreed && !suggested ? (
              <Text variant="caption" tone="muted">
                {f.agreed}
              </Text>
            ) : null}
          </View>
          {members.map((m) => {
            const on = draft.participants.includes(m.id);
            const share = result.split?.[m.id];
            return (
              <Fragment key={m.id}>
                <Rule />
                <View style={styles.person}>
                  <View style={styles.flex}>
                    <Checkbox label={label(m.id)} checked={on} onChange={(v) => toggle(m.id, v)} />
                  </View>
                  {on && draft.kind !== 'equal' ? (
                    <TextField
                      label={f.perPersonLabel(m.display_name)}
                      hideLabel
                      value={draft.values[m.id] ?? ''}
                      onChangeText={(v) => update({ values: { ...draft.values, [m.id]: v } })}
                      keyboardType={draft.kind === 'shares' ? 'number-pad' : 'decimal-pad'}
                      style={styles.valueInput}
                    />
                  ) : null}
                  <Text variant="amount" tone={on ? 'default' : 'muted'} style={styles.result}>
                    {on && share !== undefined ? formatCents(share, currency) : '—'}
                  </Text>
                </View>
              </Fragment>
            );
          })}
          <Rule />
        </Section>

        {editing ? null : (
          <View style={styles.repeat}>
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
            <Rule />
          </View>
        )}

        {!editing && ocrAvailable() ? <ReceiptReadButton onRead={onReceiptRead} /> : null}
        {scan ? (
          <ReceiptLines
            scan={scan}
            members={members
              .filter((m) => draft.participants.includes(m.id))
              .map((m) => ({ id: m.id, name: m.display_name }))}
            assignment={lineAssign}
            onAssign={(i, mid) => setLineAssign((prev) => ({ ...prev, [i]: mid }))}
            onApply={applyLines}
            attach={attachScan}
            onAttach={setAttachScan}
            currency={currency}
          />
        ) : null}

        {more ? (
          <Section label={f.more}>
            <View style={styles.block}>
              <Text variant="caption" tone="muted">
                {f.category}
              </Text>
              <View style={styles.categories} accessibilityRole="radiogroup" accessibilityLabel={f.category}>
                {CATEGORY_IDS.map((c) => {
                  const selected = draft.category === c;
                  return (
                    <Pressable
                      key={c}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected, selected }}
                      aria-checked={selected}
                      accessibilityLabel={t.expenses.categories[c]}
                      onPress={() => choose(selected ? null : c, childId)}
                      style={[
                        styles.category,
                        {
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected ? colors.primarySoft : colors.surface,
                        },
                      ]}>
                      <CategoryIcon name={c} color={selected ? colors.primary : colors.text} />
                      <Text variant="caption" tone={selected ? 'primary' : 'default'} numberOfLines={1}>
                        {t.expenses.categories[c]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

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

              <TextField
                label={f.date}
                placeholder={f.datePlaceholder}
                value={date}
                onChangeText={setDate}
                keyboardType="numbers-and-punctuation"
                error={tried && !spentAt ? f.dateInvalid : null}
              />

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
                  maxLength={500}
                  multiline
                />
              )}
            </View>
          </Section>
        ) : (
          <Button label={f.more} variant="ghost" onPress={() => setDetails(true)} />
        )}

        <Text variant="caption" tone="muted">
          {[mode, auto ? f.autoNote : f.approvalNote].filter(Boolean).join(' ')}
        </Text>
      </Columns>
      {door ? <View style={styles.under} /> : null}
    </Screen>
  );
  return (
    <View style={styles.flex}>
      {form}
      {door ? <MovementsDoor group={group.id} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { gap: space.sm },
  // Pegado a la línea que cierra el reparto: es una fila más de lo que se está decidiendo.
  repeat: { marginTop: -space.lg },
  start: { alignSelf: 'flex-start', marginLeft: -space.xl },
  center: { textAlign: 'center' },
  // Lo último del formulario se puede subir por encima del botón que flota.
  under: { height: DOOR_SPACE },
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
  symbol: { fontFamily: fonts.semibold, fontSize: 36, lineHeight: 44 },
  concept: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6, minHeight: 44 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  category: {
    minHeight: touchTarget,
    width: '31%',
    flexGrow: 1,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    gap: space.xs,
  },
  gap: { gap: space.md },
  block: { gap: space.lg, paddingVertical: space.lg },
  how: { gap: space.md, paddingVertical: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60 },
  flex: { flex: 1 },
  suggest: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  valueInput: { width: 88, textAlign: 'right' },
  result: { minWidth: 84, textAlign: 'right' },
});
