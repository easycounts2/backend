import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Logo, Notice, Screen, Spinner, Text } from '@/components/ui';
import { formatCents } from '@/domain';
import { formatDateEs } from '@/features/expenses/rules';
import { sharePdf } from '@/features/expenses/share';
import { viewAsMediator } from '@/features/legal/api';
import { buildLegalHtml, isMediatorToken, legalTotals } from '@/features/legal/report';
import type { LegalContent } from '@/features/legal/types';
import { t } from '@/i18n';
import { space } from '@/theme';

const day = (iso: string | null) => (iso ? formatDateEs(iso.slice(0, 10)) : '');

/** Vista de solo lectura para mediador o abogado: funciona sin cuenta, solo con el enlace aprobado por todos. */
export default function MediatorView() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const valid = isMediatorToken(token);
  const [content, setContent] = useState<LegalContent | null>(null);
  const [failed, setFailed] = useState(!valid);
  const L = t.legalReport;

  useEffect(() => {
    if (!valid) return;
    let alive = true;
    viewAsMediator(token)
      .then((c) => alive && setContent(c))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [token, valid]);

  if (failed) {
    return (
      <Screen>
        <Logo />
        <Notice message={L.view.invalid} />
      </Screen>
    );
  }
  if (!content) {
    return (
      <Screen>
        <Spinner accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }

  const cur = content.group.currency;
  const totals = legalTotals(content);
  return (
    <Screen>
      <Logo />
      <Text variant="title" accessibilityRole="header">
        {content.group.name}
      </Text>
      <Text tone="muted">{L.view.title}</Text>
      {content.access ? (
        <Notice tone="info" message={L.mediatorView(content.access.label, day(content.access.expires_at))} />
      ) : null}
      <Text>
        {L.summary(
          formatCents(totals.accepted, cur),
          totals.expenses,
          totals.deleted,
          totals.rejected,
          totals.disputed,
        )}
      </Text>
      <Button label={L.view.pdf} variant="secondary" onPress={() => void sharePdf(buildLegalHtml(content, ''))} />

      <Card style={styles.gap}>
        <Text variant="bodyStrong">{L.balances}</Text>
        {Object.entries(content.balances_now).map(([name, cents]) => (
          <View key={name} style={styles.row}>
            <Text style={styles.flex}>{name}</Text>
            <Text variant="amount">{formatCents(Number(cents), cur)}</Text>
          </View>
        ))}
      </Card>

      <Card style={styles.gap}>
        <Text variant="bodyStrong">{L.expenses}</Text>
        {[...content.expenses].reverse().map((e) => (
          <View key={e.id} style={styles.item}>
            <View style={styles.row}>
              <Text style={styles.flex} variant="bodyStrong" tone={e.deleted_at ? 'muted' : 'default'}>
                {e.description}
              </Text>
              <Text variant="amount">{formatCents(Number(e.amount_cents), cur)}</Text>
            </View>
            <Text variant="caption" tone="muted">
              {[
                day(e.spent_at),
                e.deleted_at ? `${L.deleted} ${day(e.deleted_at)}` : t.expenses.status[e.status],
                e.child ? L.child(e.child) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {e.decisions
              .filter((d) => d.decision)
              .map((d) => (
                <Text key={d.name} variant="caption" tone="muted">
                  {d.name}: {L.decisions[d.decision as keyof typeof L.decisions] ?? d.decision}
                  {d.reason ? ` — «${d.reason}»` : ''}
                </Text>
              ))}
          </View>
        ))}
      </Card>

      {content.settlements.length > 0 ? (
        <Card style={styles.gap}>
          <Text variant="bodyStrong">{L.settlements}</Text>
          {content.settlements.map((s, i) => (
            <View key={`${s.settled_on}-${i}`} style={styles.row}>
              <Text style={styles.flex}>
                {day(s.settled_on)} · {s.from} → {s.to} · {t.expenses.settle.methods[s.method]}
                {s.voided_at ? ` · ${L.voided} ${day(s.voided_at)}` : ''}
              </Text>
              <Text variant="amount">{formatCents(Number(s.amount_cents), cur)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  item: { gap: 2 },
});
