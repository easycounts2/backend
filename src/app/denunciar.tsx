import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DuoCircle } from '@/components/brand';
import { RadioList } from '@/components/RadioList';
import { Button, ListRow, Notice, Rule, Screen, ScreenSkeleton, Section, Text, TextField } from '@/components/ui';
import { formatDateEs } from '@/features/expenses/rules';
import { groupErrorMessage } from '@/features/groups/api';
import {
  report,
  reportAnswer,
  type ReportAnswer,
  reportWithoutAccount,
  useReportChannel,
} from '@/features/reports/api';
import { cleanReference, isPublicReason, PUBLIC_REASONS, type Reason, REASONS } from '@/features/reports/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { goBackOr } from '@/lib/upFrom';
import { space } from '@/theme';

/**
 * Denunciar. Desde un gasto o una persona ya se sabe qué es; sin eso, es el formulario público y hay que decir dónde está.
 * No se enseña el nombre ni el concepto denunciado: alguien puede estar mirando la pantalla.
 */
export default function Report() {
  const r = t.reports;
  const { gasto, persona, motivo } = useLocalSearchParams<{ gasto?: string; persona?: string; motivo?: string }>();
  const { session } = useAuth();
  const channel = useReportChannel();
  const inside = Boolean(session && (gasto || persona));
  const reasons: readonly Reason[] = inside ? REASONS : PUBLIC_REASONS;
  const [reason, setReason] = useState<Reason | null>(!inside && isPublicReason(motivo) ? motivo : null);
  const [where, setWhere] = useState('');
  const [text, setText] = useState('');
  const [email, setEmail] = useState('');
  const [key] = useState(() => Crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function send() {
    if (!reason) return setError(r.pickReason);
    if (!inside && where.trim().length < 3) return setError(r.whereMissing);
    if (!inside && text.trim().length < 10) return setError(r.textMissing);
    setBusy(true);
    setError(null);
    try {
      setReference(
        inside
          ? await report({ reason, key, expenseId: gasto, memberId: gasto ? undefined : persona, text })
          : await reportWithoutAccount({ reason, key, where, text, email }),
      );
    } catch (e) {
      setError(groupErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const head = <Stack.Screen options={{ title: r.title }} />;
  if (!channel)
    return (
      <Screen title={r.title}>
        {head}
        <ScreenSkeleton />
      </Screen>
    );

  if (!channel.open)
    return (
      <Screen title={r.title}>
        {head}
        <Text variant="display" accessibilityRole="header">
          {r.title}
        </Text>
        <Text>{r.closed}</Text>
        <Button label={t.safety.open} variant="secondary" onPress={() => router.push('/seguridad')} />
      </Screen>
    );

  if (reference)
    return (
      <Screen title={r.title} dock={<Button label={r.done} onPress={() => goBackOr('/')} />}>
        {head}
        <Text variant="display" accessibilityRole="header">
          {r.sent}
        </Text>
        <View style={styles.reference} accessibilityLiveRegion="polite">
          <Text variant="label" tone="muted">
            {r.reference}
          </Text>
          <Text variant="title" selectable style={styles.code}>
            {reference}
          </Text>
          <Button
            label={copied ? r.copied : r.copy}
            variant="ghost"
            onPress={() => void Clipboard.setStringAsync(reference).then(() => setCopied(true))}
          />
        </View>
        <Text variant="caption" tone="muted" style={styles.center}>
          {r.keepSafe}
        </Text>
        {/* Debajo de la referencia: en un móvil pequeño la taparía, y es lo único que no se vuelve a enseñar. */}
        <DuoCircle
          open={0}
          top={{ label: r.circle.yours, word: r.circle.report }}
          bottom={{ label: r.circle.ours, word: r.circle.received }}
        />
        <Text>{r.sentBody}</Text>
      </Screen>
    );

  return (
    <Screen title={r.title} dock={<Button label={r.send} loading={busy} onPress={() => void send()} />}>
      {head}
      <Text variant="display" accessibilityRole="header">
        {gasto && inside ? r.titleExpense : inside ? r.titlePerson : r.titlePublic}
      </Text>
      <Text>{inside ? r.quiet : r.intro}</Text>
      <RadioList
        label={r.reason}
        options={reasons.map((x) => ({ value: x as string, label: r.reasons[x], hint: r.hints[x] }))}
        value={reason ?? ''}
        onChange={(x) => {
          setReason(x as Reason);
          setError(null);
        }}
      />
      {reason === 'amenazas' ? (
        <View style={styles.gap}>
          <Notice tone="info" message={r.danger} />
          <Button label={r.call} variant="secondary" onPress={() => void Linking.openURL('tel:112')} />
        </View>
      ) : null}
      {inside && reason === 'falso' ? <Notice tone="info" message={r.disagree} /> : null}
      {inside ? null : (
        <TextField label={r.where} hint={r.whereHint} value={where} onChangeText={setWhere} maxLength={300} reserve />
      )}
      <TextField
        label={inside ? r.textOptional : r.text}
        value={text}
        onChangeText={setText}
        maxLength={2000}
        multiline
        style={styles.area}
      />
      {inside ? null : (
        <TextField
          label={r.email}
          hint={r.emailHint}
          value={email}
          onChangeText={setEmail}
          maxLength={200}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
      )}
      <Notice message={error} />
      <Text variant="caption" tone="muted">
        {r.honest}
      </Text>
      {inside ? null : <Check email={channel.email} />}
    </Screen>
  );
}

/** Mirar en qué quedó, con la referencia y nada más. */
function Check({ email }: { email: string | null }) {
  const r = t.reports;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<ReportAnswer | null>(null);

  async function look() {
    const clean = cleanReference(code);
    setAnswer(null);
    if (!clean) return setError(r.check.bad);
    setBusy(true);
    setError(null);
    try {
      const a = await reportAnswer(clean);
      if (a) setAnswer(a);
      else setError(r.check.none);
    } catch (e) {
      setError(groupErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section label={r.check.section}>
      <View style={styles.block}>
        <TextField
          label={r.reference}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={20}
          onSubmitEditing={() => void look()}
          error={error}
        />
        <Button
          label={r.check.action}
          variant="secondary"
          loading={busy}
          disabled={!code.trim()}
          onPress={() => void look()}
        />
        {answer ? (
          <View style={styles.gap} accessibilityLiveRegion="polite">
            <Text variant="bodyStrong">{answer.outcome ? r.outcomes[answer.outcome] : r.check.waiting}</Text>
            {answer.answer ? <Text>{answer.answer}</Text> : null}
            <Text variant="caption" tone="muted">
              {answer.decided_at
                ? r.check.decided(formatDateEs(answer.decided_at.slice(0, 10)))
                : r.check.sentOn(formatDateEs(answer.created_at.slice(0, 10)))}
            </Text>
            {answer.decided_at ? <Text variant="caption">{r.check.appeal}</Text> : null}
          </View>
        ) : null}
      </View>
      {email ? (
        <>
          <Rule />
          <ListRow label={r.write} hint={email} onPress={() => void Linking.openURL(`mailto:${email}`)} />
        </>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  block: { gap: space.md, paddingVertical: space.md },
  area: { minHeight: 120, paddingTop: space.md, textAlignVertical: 'top' },
  reference: { alignItems: 'center', gap: space.xs },
  center: { textAlign: 'center' },
  code: { fontVariant: ['tabular-nums'], letterSpacing: 2 },
});
