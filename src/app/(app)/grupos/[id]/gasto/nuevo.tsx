import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { shareFraction, SplitCircle } from '@/components/brand';
import { Pressable, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { Button, Card, Checkbox, ChipGroup, Notice, Screen, Spinner, Text, TextField, useToast } from '@/components/ui';
import { formatCents, parseAmount } from '@/domain';
import {
  expenseErrorMessage,
  getExpense,
  listPreapprovals,
  listRules,
  saveExpense,
  uploadReceipt,
} from '@/features/expenses/api';
import { expectedMode } from '@/features/expenses/approvalRules';
import { CATEGORY_IDS, categoryLabel } from '@/features/expenses/categories';
import { ocrAvailable } from '@/features/expenses/ocr';
import { isNetworkError } from '@/features/expenses/outbox';
import { itemizedSplit, type LineAssignment } from '@/features/expenses/receipt';
import { ReceiptLines, ReceiptReadButton, type ScannedReceipt } from '@/features/expenses/ReceiptScan';
import { suggestCategory } from '@/features/expenses/suggest';
import { queueExpense } from '@/features/expenses/useOutbox';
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
import type { ApprovalRule, Preapproval, SplitKind } from '@/features/expenses/types';
import { useGroup } from '@/features/groups/hooks';
import { assignChild, listChildren, listPresetRows } from '@/features/planning/api';
import { groupPresets, presetFor } from '@/features/planning/rules';
import type { Child, SplitPreset } from '@/features/planning/types';
import { activeMembers, canWrite, myMember, sortMembers } from '@/features/groups/rules';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { radius, space, touchTarget, useTheme } from '@/theme';

const KINDS: SplitKind[] = ['equal', 'percent', 'exact', 'shares'];

export default function ExpenseForm() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId?: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { colors } = useTheme();
  const catSuggest = useCategorySuggest();
  const toast = useToast();
  const { data: group, loading } = useGroup(id);
  const editing = Boolean(expenseId);

  const [edited, setDraft] = useState<ExpenseDraft | null>(null);
  const [date, setDate] = useState(formatDateEs(isoDate()));
  const [note, setNote] = useState('');
  const [extraordinary, setExtraordinary] = useState(false);
  const [preapprovalId, setPreapprovalId] = useState<string | null>(null);
  const [preapprovals, setPreapprovals] = useState<Preapproval[]>([]);
  const [rules, setRules] = useState<ApprovalRule[]>([]);
  const [children, setChildren] = useState<Child[]>([]);
  const [presets, setPresets] = useState<SplitPreset[]>([]);
  const [childId, setChildId] = useState<string | null>(null);
  const [savedChildId, setSavedChildId] = useState<string | null>(null);
  const [appliedPreset, setAppliedPreset] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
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
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const members = useMemo(() => (group ? sortMembers(activeMembers(group)) : []), [group]);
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
      description: '',
      amount: '',
      category: null,
      payerId: me?.id ?? ids[0] ?? null,
      kind,
      participants: ids,
      values: defaultValues(kind, ids, { agreed }),
    };
  }, [group, expenseId, members, me?.id, agreed, hasAgreed]);

  // Primer gasto en menos de 30 s (objetivo 4.5): se cronometra desde que se abre el formulario.
  useEffect(() => {
    if (!expenseId) analytics.startTimer('expense');
  }, [expenseId]);

  // Edición: se carga el gasto y se rellena el formulario con lo guardado.
  useEffect(() => {
    if (!expenseId) return;
    let alive = true;
    void getExpense(expenseId).then((e) => {
      if (!alive) return;
      if (!e) return setNotice(t.groups.detail.notFound);
      const values: Record<string, string> = {};
      for (const s of e.shares) {
        if (e.split === 'percent') values[s.member_id] = formatBasisPoints(s.weight ?? 0);
        if (e.split === 'shares') values[s.member_id] = String(s.weight ?? 0);
        if (e.split === 'exact') values[s.member_id] = (s.amount_cents / 100).toFixed(2).replace('.', ',');
      }
      setDraft({
        description: e.description,
        amount: (e.amount_cents / 100).toFixed(2).replace('.', ','),
        category: e.category,
        payerId: e.payers[0]?.member_id ?? null,
        payerAmounts:
          e.payers.length > 1
            ? Object.fromEntries(
                e.payers.map((p) => [p.member_id, (p.amount_cents / 100).toFixed(2).replace('.', ',')]),
              )
            : null,
        kind: e.split,
        participants: e.shares.map((s) => s.member_id),
        values,
      });
      setDate(formatDateEs(e.spent_at));
      setNote(e.note ?? '');
      setExtraordinary(e.is_extraordinary);
      setPreapprovalId(e.preapproval_id);
      setChildId(e.child_id ?? null);
      setSavedChildId(e.child_id ?? null);
      if (e.orig_currency && e.orig_amount_cents && e.fx_rate && e.fx_date)
        setFx({
          currency: e.orig_currency,
          amount: (e.orig_amount_cents / 100).toFixed(2).replace('.', ','),
          rate: String(e.fx_rate).replace('.', ','),
          date: e.fx_date,
          source: e.fx_source ?? 'manual',
        });
    });
    return () => {
      alive = false;
    };
  }, [expenseId]);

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

  if ((loading && !group) || (group && !draft && !notice)) {
    return (
      <Screen>
        <Spinner accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  if (!group || !draft || !canWrite(me?.role) || group.archived_at) {
    return (
      <Screen>
        <Notice message={notice ?? t.groups.detail.readOnly} />
        <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const f = t.expenses.form;
  const currency = group.currency;
  const result = computeDraft(draft, currency);
  const spentAt = parseDateEs(date);
  const descriptionError = tried && !draft.description.trim() ? f.errors.description : null;
  // Sugerencia solo si aún no hay categoría elegida y está activada en Perfil.
  const suggestion =
    catSuggest.enabled && !draft.category ? suggestCategory(draft.description, catSuggest.memory) : null;
  const usable = preapprovals.filter((p) => p.status === 'approved' || (p.status === 'used' && p.id === preapprovalId));
  const update = (patch: Partial<ExpenseDraft>) => setDraft({ ...draft, ...patch });

  // Otra divisa: el importe del grupo sale del original por el tipo (mismo redondeo que el servidor).
  const fxOrig = fx ? parseAmount(fx.amount) : null;
  const fxRate = fx ? parseRate(fx.rate) : null;
  const fxGroupCents = fxOrig && fxOrig > 0 && fxRate ? toGroupCents(fxOrig, fxRate) : null;
  const centsText = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2).replace('.', ','));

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
      rate: q ? String(q.rate).replace('.', ',') : '',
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
      .map((m) => `${m.display_name} ${formatBasisPoints(values[m.id])} %`)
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
    if (!draft!.description.trim() || result.error || !result.total || !spentAt) return;
    if (fx && (!fxOrig || !fxRate || fxGroupCents !== result.total)) return setNotice(f.fx.invalid);
    setSaving(true);
    const input = {
      groupId: group!.id,
      expenseId: expenseId ?? null,
      description: draft!.description.trim(),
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
      if (childId !== savedChildId) {
        // El hijo va aparte; si falla, el gasto ya está guardado y se puede asignar desde el detalle.
        await assignChild(savedId ?? expenseId!, childId).catch(() => undefined);
      }
      if (!expenseId) {
        const duration = analytics.stopTimer('expense');
        const payers = result.payers.length > 1 ? 'many' : 'one';
        analytics
          .isFirst('expense_created')
          .then((first) => track('expense_created', { first, split: draft!.kind, payers, source: 'manual', duration }))
          .catch(() => undefined);
      }
      router.back();
    } catch (e) {
      if (isNetworkError(e) && userId) {
        if (expenseId) {
          setNotice(t.expenses.outbox.editOffline);
        } else {
          // Sin conexión: se guarda en el móvil con la misma clave y se envía solo después.
          await queueExpense(userId, { ...input, clientKey: attempt.current.key });
          void catSuggest.learn(input.description, input.category ?? null);
          toast({ message: t.expenses.outbox.queued, duration: 6000 });
          router.back();
        }
      } else setNotice(expenseErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const effect = myBalanceEffect(result, me?.id);
  const perPerson =
    draft.kind === 'equal' && result.split && draft.participants.length > 0
      ? f.eachOne(formatCents(Math.max(...Object.values(result.split)), currency))
      : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: editing ? f.titleEdit : f.titleNew }} />
      <Text variant="title" accessibilityRole="header">
        {editing ? f.titleEdit : f.titleNew}
      </Text>
      {editing ? <Notice tone="info" message={f.editWarning} /> : null}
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

      <TextField
        label={f.amount}
        placeholder={f.amountPlaceholder}
        keyboardType="decimal-pad"
        inputMode="decimal"
        value={draft.amount}
        onChangeText={(amount) => update({ amount })}
        error={tried && result.total === null ? f.errors.amount : null}
        style={styles.amount}
        // Con otra divisa el importe del grupo se calcula: no se escribe a mano.
        editable={fx === null}
        autoFocus={!editing}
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
        <Card style={styles.fxCard}>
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
              fxLoading ? f.fx.loading : fx.source === 'ecb' && fx.date ? f.fx.ecb(formatDateEs(fx.date)) : f.fx.manual
            }
          />
          {fxGroupCents ? <Text variant="bodyStrong">{f.fx.result(formatCents(fxGroupCents, currency))}</Text> : null}
        </Card>
      ) : null}
      <TextField
        label={f.description}
        placeholder={f.descriptionPlaceholder}
        value={draft.description}
        onChangeText={(description) => update({ description })}
        maxLength={120}
        error={descriptionError}
      />

      {suggestion ? (
        <Card style={styles.suggest}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{f.suggest.question(categoryLabel(suggestion.category))}</Text>
            <Text variant="caption" tone="muted">
              {suggestion.reason === 'memory'
                ? f.suggest.memory(suggestion.word, categoryLabel(suggestion.category))
                : f.suggest.keyword(suggestion.word)}
            </Text>
          </View>
          <Button label={f.suggest.use} variant="secondary" onPress={() => choose(suggestion.category, childId)} />
        </Card>
      ) : null}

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
            ...children.filter((c) => !c.archived_at || c.id === childId).map((c) => ({ value: c.id, label: c.name })),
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

      {draft.payerAmounts ? (
        <Card style={styles.gap}>
          <Text variant="label" tone="muted">
            {f.paidBy}
          </Text>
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
                placeholder="0,00"
                style={styles.valueInput}
              />
            </View>
          ))}
          <Button label={f.onePayer} variant="ghost" onPress={() => update({ payerAmounts: null })} />
        </Card>
      ) : (
        <>
          <ChipGroup
            label={f.paidBy}
            options={members.map((m) => ({ value: m.id, label: m.display_name }))}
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

      <Card style={styles.gap}>
        <Text variant="label" tone="muted">
          {f.splitBetween}
        </Text>
        {members.map((m) => (
          <Checkbox
            key={m.id}
            label={m.display_name}
            checked={draft.participants.includes(m.id)}
            onChange={(on) => toggle(m.id, on)}
          />
        ))}
      </Card>

      <ChipGroup
        label={f.splitHow}
        options={KINDS.map((k) => ({ value: k, label: t.expenses.splitKinds[k] }))}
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
      {draft.kind === 'percent' && hasAgreed && !suggested ? (
        <Text variant="caption" tone="muted">
          {f.agreed}
        </Text>
      ) : null}

      <Card style={styles.gap}>
        {draft.participants.map((mid) => {
          const m = members.find((x) => x.id === mid);
          const share = result.split?.[mid];
          return (
            <View key={mid} style={styles.row}>
              <Text style={styles.flex} numberOfLines={1}>
                {m?.display_name}
              </Text>
              {draft.kind !== 'equal' ? (
                <TextField
                  label={f.perPersonLabel(m?.display_name ?? '')}
                  hideLabel
                  value={draft.values[mid] ?? ''}
                  onChangeText={(v) => update({ values: { ...draft.values, [mid]: v } })}
                  keyboardType={draft.kind === 'shares' ? 'number-pad' : 'decimal-pad'}
                  style={styles.valueInput}
                />
              ) : null}
              <Text variant="amount" style={styles.result}>
                {share !== undefined ? formatCents(share, currency) : '—'}
              </Text>
            </View>
          );
        })}
        <View style={styles.liveSplit}>
          {/* Reparto vivo: la mitad de arriba es tu parte, con el área exacta del importe. */}
          <SplitCircle
            size={36}
            fraction={result.total && me ? shareFraction(result.split?.[me.id] ?? 0, result.total) : 0.5}
            apart={result.error && result.total ? 1 : 0}
            label={
              result.total && me && !result.error
                ? f.liveSplit(formatCents(result.split?.[me.id] ?? 0, currency), formatCents(result.total, currency))
                : undefined
            }
          />
          <Text
            variant="bodyStrong"
            tone={result.error && result.total ? 'danger' : 'primary'}
            accessibilityLiveRegion="polite"
            style={styles.flex}>
            {result.total === null ? ' ' : (result.error ?? perPerson ?? f.balanced)}
          </Text>
        </View>
        {effect !== null ? (
          <Text variant="caption" tone="muted" accessibilityLiveRegion="polite">
            {effect > 0
              ? f.effectOwed(formatCents(effect, currency))
              : effect < 0
                ? f.effectOwe(formatCents(-effect, currency))
                : f.effectNone}
          </Text>
        ) : null}
        {result.total ? (
          <Text variant="caption" tone="muted" accessibilityLiveRegion="polite">
            {t.expenses.rules.preview(
              t.expenses.detail.modes[
                extraordinary && preapprovalId
                  ? 'preapproved'
                  : expectedMode(rules, draft.category, result.total, Boolean(group.auto_accept))
              ],
            )}
          </Text>
        ) : null}
      </Card>

      {group.requires_approval ? (
        <Card style={styles.gap}>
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
        </Card>
      ) : null}

      <TextField
        label={f.note}
        placeholder={f.notePlaceholder}
        value={note}
        onChangeText={setNote}
        maxLength={500}
        multiline
      />

      <Text variant="caption" tone="muted">
        {group.auto_accept ? f.autoNote : f.approvalNote}
      </Text>
      <Notice message={notice} />
      <Button
        label={editing ? f.saveEdit : f.save}
        loading={saving}
        disabled={Boolean(result.error) && tried}
        onPress={save}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  liveSplit: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  amount: { fontSize: 28, minHeight: 64 },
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
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  fxCard: { gap: space.md },
  suggest: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  valueInput: { width: 88, textAlign: 'right' },
  result: { minWidth: 84, textAlign: 'right' },
});
