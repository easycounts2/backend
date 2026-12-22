import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { LoadState } from '@/components/LoadState';
import { AnimatedAmount, BarFill, Button, Card, Notice, Screen, Text, Odometer, useToast } from '@/components/ui';
import { categoryLabel } from '@/features/expenses/categories';
import { useLedger } from '@/features/expenses/hooks';
import { isoDate } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { monthLabel } from '@/features/planning/format';
import { monthOf, previousMonth } from '@/features/planning/rules';
import { monthlyTrend, monthStats, shareableSummary } from '@/features/stats/stats';
import { ShareCard, type ShareCardRef } from '@/features/stats/ShareCard';
import { shareCardText } from '@/features/stats/shareCard';
import { shareCardImage } from '@/features/stats/shareImage';

import { t } from '@/i18n';
import { radius, space, useTheme } from '@/theme';
import { useMoney } from '@/lib/discreet';
import { SplitCircle } from '@/components/brand';
import { EmptyState } from '@/components/EmptyState';
import { PremiumGate } from '@/features/billing/PremiumGate';

function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
}

/** Estadísticas del grupo: solo gastos aceptados, como los saldos. */
function GroupStats() {
  const money = useMoney();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const s = t.stats;
  const { data: group, loading, error, reload } = useGroup(id);
  const ledger = useLedger(id);
  const current = monthOf(isoDate(new Date()));
  const [month, setMonth] = useState(current);
  const cardRef = useRef<ShareCardRef>(null);
  const toast = useToast();

  if (!group) {
    return <LoadState loading={loading} error={error} onRetry={() => void reload()} />;
  }

  const currency = group.currency;
  const stats = monthStats(ledger.data.expenses, month);
  const trend = monthlyTrend(ledger.data.expenses, month);
  const maxTrend = Math.max(1, ...trend.map((m) => m.cents));
  const settled = ledger.data.balances.every((b) => b.net_cents === 0);
  const nameOf = (memberId: string) => group.members.find((m) => m.id === memberId)?.display_name ?? '—';
  const payers = Object.entries(stats.paidBy).sort((a, b) => b[1] - a[1]);

  const card = shareCardText(shareableSummary(stats, settled));

  async function shareImage() {
    try {
      if (!(await shareCardImage(cardRef, card))) toast({ message: s.card.failed });
    } catch {
      toast({ message: s.card.failed });
    }
  }

  async function share() {
    const sum = shareableSummary(stats, settled);
    const top = sum.top.map((c) => `${categoryLabel(c.category).toLowerCase()} ${c.percent} %`).join(', ');
    await Share.share({ message: s.summary(monthLabel(sum.month), sum.count, top, sum.settled) });
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: s.title }} />
      <View style={styles.monthRow}>
        <Button
          label="‹"
          accessibilityLabel={s.prev}
          variant="secondary"
          onPress={() => setMonth(previousMonth(month))}
        />
        <Text variant="heading" style={styles.monthLabel} accessibilityLiveRegion="polite">
          {monthLabel(month)}
        </Text>
        <Button
          label="›"
          accessibilityLabel={s.next}
          variant="secondary"
          disabled={month >= current}
          onPress={() => setMonth(nextMonth(month))}
        />
      </View>

      <Notice message={ledger.error} />

      <Card style={styles.gap}>
        <View style={styles.row}>
          <Text variant="label" tone="muted" style={styles.flex}>
            {s.total}
          </Text>
          {/* Resumen sobrio: el círculo cerrado si el grupo está al día, abierto si no. */}
          <SplitCircle
            size={32}
            apart={settled ? 0 : 0.5}
            shift={settled ? 0 : 0.4}
            settle={settled}
            label={settled ? t.design.groupSquare : t.design.groupOpen(0)}
          />
        </View>
        <AnimatedAmount cents={stats.totalCents} currency={currency} variant="display" />
        <Text tone="muted">{s.countLine(stats.count)}</Text>
        {stats.pendingCount > 0 ? <Text variant="caption">{s.pending(stats.pendingCount)}</Text> : null}
      </Card>

      {stats.count === 0 ? (
        <EmptyState title={monthLabel(month)} body={s.empty} />
      ) : (
        <>
          <Text variant="label" tone="muted">
            {s.byCategory}
          </Text>
          <Card style={styles.gap}>
            {stats.byCategory.map((c) => (
              <View key={c.category} style={styles.gapSm}>
                <View style={styles.row}>
                  <CategoryIcon name={c.category} color={colors.primary} />
                  <Text style={styles.flex}>{categoryLabel(c.category)}</Text>
                  {/* Los porcentajes ruedan al cambiar de mes (cuentakilómetros). */}
                  <Odometer cents={0} text={`${c.percent} %`} variant="caption" />
                  <Text variant="amount">{money(c.cents, currency)}</Text>
                </View>
                <View
                  style={[styles.track, { backgroundColor: colors.surfaceMuted }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants">
                  <BarFill ratio={c.percent / 100} color={colors.primary} />
                </View>
              </View>
            ))}
          </Card>

          <Text variant="label" tone="muted">
            {s.paidBy}
          </Text>
          <Card style={styles.gap}>
            {payers.map(([mid, cents]) => (
              <View key={mid} style={styles.row}>
                <Text style={styles.flex}>{nameOf(mid)}</Text>
                <Text variant="amount">{money(cents, currency)}</Text>
              </View>
            ))}
          </Card>
        </>
      )}

      <Text variant="label" tone="muted">
        {s.trend}
      </Text>
      <Card style={styles.gap}>
        {trend.map((m) => (
          <View key={m.month} style={styles.row}>
            <Text variant="caption" style={styles.trendLabel}>
              {monthLabel(m.month)}
            </Text>
            <View
              style={[styles.track, styles.flex, { backgroundColor: colors.surfaceMuted }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants">
              <BarFill ratio={m.cents / maxTrend} color={m.month === month ? colors.primary : colors.accent} />
            </View>
            <Text variant="caption" style={styles.trendAmount}>
              {money(m.cents, currency)}
            </Text>
          </View>
        ))}
      </Card>

      {stats.count > 0 ? (
        <View style={styles.cardWrap}>
          <Text variant="label">{s.card.title}</Text>
          <ShareCard ref={cardRef} text={card} />
        </View>
      ) : null}
      <Button label={s.card.shareImage} disabled={stats.count === 0} onPress={() => void shareImage()} />
      <Button label={s.card.shareText} variant="secondary" disabled={stats.count === 0} onPress={() => void share()} />
      <Text variant="caption" tone="muted">
        {s.shareHint}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardWrap: { alignItems: 'center', gap: space.sm, marginTop: space.lg },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  monthLabel: { flex: 1, textAlign: 'center' },
  gap: { gap: space.md },
  gapSm: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  track: { height: 8, borderRadius: radius.md, overflow: 'hidden' },
  trendLabel: { width: 92 },
  trendAmount: { width: 84, textAlign: 'right', fontVariant: ['tabular-nums'] },
});

export default function GatedGroupStats() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <PremiumGate groupId={id} feature="stats">
      <GroupStats />
    </PremiumGate>
  );
}
