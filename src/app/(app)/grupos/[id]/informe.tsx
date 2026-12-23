import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { DuoCircle } from '@/components/brand';
import { LoadState } from '@/components/LoadState';
import { Button, Section, ChipGroup, Notice, Screen, Text, TextField } from '@/components/ui';
import { expenseErrorMessage } from '@/features/expenses/api';
import { formatDateEs, isoDate } from '@/features/expenses/rules';
import { shareCsv, shareJson, sharePdf } from '@/features/expenses/share';
import { useGroup } from '@/features/groups/hooks';
import { canWrite, myMember } from '@/features/groups/rules';
import {
  approveMediator,
  checkLedger,
  generateReport,
  listGrants,
  listReports,
  proposeMediator,
  reportFile,
  revokeMediator,
  verifyReport,
} from '@/features/legal/api';
import { buildLegalCsv, buildLegalHtml, buildMediatorUrl, grantState, missingApprovals } from '@/features/legal/report';
import type { LedgerCheck, LegalReport, MediatorGrant } from '@/features/legal/types';
import { shortHash } from '@/features/planning/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { PremiumGate } from '@/features/billing/PremiumGate';

type Range = 'three' | 'year' | 'all';

function rangeStart(range: Range, today: string): string {
  if (range === 'all') return '2000-01-01';
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - (range === 'three' ? 3 : 12));
  return d.toISOString().slice(0, 10);
}

const day = (iso: string | null) => (iso ? formatDateEs(iso.slice(0, 10)) : '');

/** Informe legal con huella y acceso temporal de solo lectura para mediador o abogado. */
function LegalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading, error: groupError, reload: reloadGroup } = useGroup(id);
  const [reports, setReports] = useState<LegalReport[] | null>(null);
  const [grants, setGrants] = useState<MediatorGrant[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('year');
  const [label, setLabel] = useState('');
  const [days, setDays] = useState('14');
  const [link, setLink] = useState<string | null>(null);
  const [verified, setVerified] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);
  const [ledger, setLedger] = useState<LedgerCheck | null>(null);
  const L = t.legalReport;

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setLoadError(null);
      const [r, g] = await Promise.all([listReports(id), listGrants(id)]);
      setReports(r);
      setGrants(g);
    } catch (e) {
      setLoadError(expenseErrorMessage(e));
    }
  }, [id]);

  useFocusLoad(load);

  if (!group || reports === null) {
    return (
      <LoadState
        loading={loading || (!loadError && reports === null)}
        error={groupError ?? loadError}
        onRetry={() => {
          void reloadGroup();
          void load();
        }}
      />
    );
  }

  const me = myMember(group, session?.user.id ?? null);
  const writer = canWrite(me?.role, isGuest) && !group.archived_at;
  const decider = !!me && me.role !== 'observer';
  const today = isoDate();
  const daysNum = Number(days);
  const daysOk = Number.isInteger(daysNum) && daysNum >= 1 && daysNum <= 30;
  const current = grants.find((g) => ['proposed', 'active'].includes(grantState(g)));

  const active = !!current && grantState(current) === 'active';
  const pending = current && !active ? missingApprovals(group.members, current.approvals) : [];

  async function act(key: string, fn: () => Promise<unknown>, done: string, after?: () => void) {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      after?.();
      setNotice({ message: done, tone: 'info' });
      await load();
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen title={L.screenTitle}>
      <Stack.Screen options={{ title: L.screenTitle }} />
      <Text variant="display" accessibilityRole="header">
        {L.screenTitle}
      </Text>
      {/* Quién ve el historial: el grupo y, solo si todos lo aprueban, alguien de fuera. */}
      <DuoCircle
        open={active ? 0 : current ? 1 : 0.4}
        outline={current ? undefined : L.circle.nobody}
        top={{ label: L.circle.groupSees, word: L.circle.everything }}
        bottom={
          active
            ? { label: current.label, word: L.circle.readOnly, line: L.mediator.until(day(current.expires_at)) }
            : {
                label: L.circle.missing(pending.length),
                word: pending.length === 1 ? pending[0].display_name : L.circle.people(pending.length),
              }
        }
      />
      <Text tone="muted">{L.intro}</Text>
      <Notice message={notice?.message} tone={notice?.tone} />

      <Section inset label={L.reports.title}>
        {me ? (
          <>
            <ChipGroup
              label={L.reports.range}
              options={(['three', 'year', 'all'] as const).map((r) => ({ value: r, label: L.reports.ranges[r] }))}
              value={range}
              onChange={setRange}
            />
            <Button
              label={L.reports.generate}
              variant="secondary"
              loading={busy === 'gen'}
              onPress={() =>
                void act('gen', () => generateReport(group.id, rangeStart(range, today), today), L.reports.generated)
              }
            />
          </>
        ) : null}
        {reports.length === 0 ? <Text tone="muted">{L.reports.none}</Text> : null}
        {reports.map((r) => (
          <View key={r.id} style={styles.item}>
            <Text variant="bodyStrong">{L.reports.item(day(r.period_from), day(r.period_to))}</Text>
            <Text variant="caption" tone="muted">
              {L.reports.created(day(r.created_at))} · {t.planning.closings.hash(shortHash(r.hash))}
            </Text>
            <View style={styles.row}>
              <Button
                label={L.reports.pdf}
                variant="ghost"
                style={styles.flex}
                loading={busy === `pdf-${r.id}`}
                onPress={() => void act(`pdf-${r.id}`, () => sharePdf(buildLegalHtml(r.content, r.hash)), '')}
              />
              <Button
                label={L.reports.csv}
                variant="ghost"
                style={styles.flex}
                loading={busy === `csv-${r.id}`}
                onPress={() =>
                  void act(
                    `csv-${r.id}`,
                    () => shareCsv(`easycounts-${r.created_at.slice(0, 10)}.csv`, buildLegalCsv(r.content, r.hash)),
                    '',
                  )
                }
              />
            </View>
            <Button
              label={L.dataFile}
              variant="ghost"
              loading={busy === `file-${r.id}`}
              onPress={() =>
                void act(
                  `file-${r.id}`,
                  async () => shareJson(`easycounts-${r.created_at.slice(0, 10)}.json`, await reportFile(r.id)),
                  L.dataFileHint,
                )
              }
            />
            <Button
              label={L.reports.verify}
              variant="ghost"
              loading={busy === `v-${r.id}`}
              onPress={async () => {
                setBusy(`v-${r.id}`);
                try {
                  const ok = await verifyReport(r.id);
                  setVerified((v) => ({ ...v, [r.id]: Boolean(ok) }));
                } catch (e) {
                  setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
                } finally {
                  setBusy(null);
                }
              }}
            />
            {verified[r.id] !== undefined ? (
              <Notice
                tone={verified[r.id] ? 'info' : 'danger'}
                message={verified[r.id] ? L.reports.verified : L.reports.tampered}
              />
            ) : null}
          </View>
        ))}
      </Section>

      <Section inset label={L.record.title}>
        <Text variant="caption" tone="muted">
          {L.record.body}
        </Text>
        {ledger ? (
          <Notice
            tone={ledger.intact ? 'info' : 'danger'}
            message={!ledger.intact ? L.record.bad : ledger.entries ? L.record.ok(ledger.entries) : L.record.empty}
          />
        ) : null}
        <Button
          label={L.record.check}
          variant="secondary"
          loading={busy === 'ledger'}
          onPress={() => void act('ledger', async () => setLedger(await checkLedger(group.id)), '')}
        />
        <Button label={L.record.verifier} variant="ghost" onPress={() => router.push('/verificar')} />
      </Section>

      <Section inset label={L.mediator.title}>
        <Text variant="caption" tone="muted">
          {L.mediator.body}
        </Text>

        {link ? (
          <View style={styles.gap}>
            <Notice tone="info" message={L.mediator.linkOnce} />
            <Text selectable>{link}</Text>
            <View style={styles.row}>
              <Button
                label={L.mediator.copy}
                variant="secondary"
                style={styles.flex}
                onPress={async () => {
                  await Clipboard.setStringAsync(link);
                  setNotice({ message: L.mediator.copied, tone: 'info' });
                }}
              />
              <Button
                label={L.mediator.share}
                variant="secondary"
                style={styles.flex}
                onPress={() => {
                  const message = L.mediator.shareMessage(group.name, link);
                  void Share.share(Platform.OS === 'ios' ? { message, url: link } : { message });
                }}
              />
            </View>
          </View>
        ) : null}

        {grants.length === 0 ? <Text tone="muted">{L.mediator.none}</Text> : null}
        {grants.map((g) => {
          const state = grantState(g);
          const missing = missingApprovals(group.members, g.approvals);
          const iApproved = !!me && g.approvals.some((a) => a.member_id === me.id);
          const views = g.accesses?.[0]?.count ?? 0;
          return (
            <View key={g.id} style={styles.item}>
              <Text variant="bodyStrong">
                {g.label} · {L.mediator.states[state]}
              </Text>
              {state === 'proposed' && missing.length > 0 ? (
                <Text variant="caption" tone="muted">
                  {L.mediator.missing(missing.map((m) => m.display_name).join(', '))}
                </Text>
              ) : null}
              {state === 'active' ? (
                <Text variant="caption" tone="muted">
                  {L.mediator.until(day(g.expires_at))} · {L.mediator.accesses(views)}
                </Text>
              ) : null}
              {state === 'proposed' || state === 'active' ? (
                <View style={styles.row}>
                  {state === 'proposed' && decider && !iApproved ? (
                    <Button
                      label={L.mediator.approve}
                      style={styles.flex}
                      loading={busy === `ap-${g.id}`}
                      onPress={() => void act(`ap-${g.id}`, () => approveMediator(g.id), L.mediator.approved)}
                    />
                  ) : null}
                  {me ? (
                    <Button
                      label={L.mediator.revoke}
                      variant="ghost"
                      style={styles.flex}
                      loading={busy === `rv-${g.id}`}
                      onPress={() =>
                        void act(
                          `rv-${g.id}`,
                          () => revokeMediator(g.id),
                          L.mediator.revoked,
                          () => setLink(null),
                        )
                      }
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}

        {writer && !current ? (
          <View style={styles.gap}>
            <TextField
              label={L.mediator.label}
              placeholder={L.mediator.labelPlaceholder}
              value={label}
              onChangeText={setLabel}
              maxLength={80}
            />
            <TextField
              label={L.mediator.days}
              value={days}
              onChangeText={setDays}
              keyboardType="number-pad"
              error={daysOk ? null : L.mediator.invalidDays}
            />
            <Button
              label={L.mediator.propose}
              loading={busy === 'prop'}
              disabled={label.trim().length < 2 || !daysOk}
              onPress={() =>
                void act(
                  'prop',
                  async () => {
                    const row = await proposeMediator(group.id, label.trim(), daysNum);
                    setLink(buildMediatorUrl(row.token));
                  },
                  L.mediator.proposed,
                  () => setLabel(''),
                )
              }
            />
          </View>
        ) : null}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  flex: { flex: 1 },
  item: { gap: space.xs, paddingTop: space.sm },
});

export default function GatedLegalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <PremiumGate groupId={id} feature="reports">
      <LegalScreen />
    </PremiumGate>
  );
}
