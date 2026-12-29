import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { LoadState } from '@/components/LoadState';
import {
  AnimatedAmount,
  BarFill,
  Button,
  ListRow,
  Notice,
  Screen,
  Section,
  Text,
  Odometer,
  useToast,
} from '@/components/ui';
import { categoryLabel } from '@/features/expenses/categories';
import { useLedger } from '@/features/expenses/hooks';
import { isoDate } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { monthLabel } from '@/features/planning/format';
import { monthOf, previousMonth } from '@/features/planning/rules';
import { monthlyTrend, monthStats, shareableSummary } from '@/features/stats/stats';
import { lastMonthWithExpenses } from '@/features/stats/year';
import { ShareCard, type ShareCardRef } from '@/features/stats/ShareCard';
import { shareCardText } from '@/features/stats/shareCard';
import { shareCardImage } from '@/features/stats/shareImage';
import { shareOrCopy } from '@/features/stats/shareText';

import type { CurrencyCode } from '@/domain';
import { percentText, t } from '@/i18n';
import { radius, space, useTheme } from '@/theme';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { BarFace, LivingMark, shareFraction, useMarkSize } from '@/components/brand';
import { EmptyState } from '@/components/EmptyState';
import { useGroupBilling } from '@/features/billing/hooks';

function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
}

/**
 * Estadísticas del grupo: solo gastos aceptados, como los saldos. Sin pase (`full` falso) queda lo que es gratis:
 * el resumen del mes y el del año, para compartir.
 */
function GroupStats({ full }: { full: boolean }) {
  const money = useMoney();
  const { id, mes } = useLocalSearchParams<{ id: string; mes?: string }>();
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const size = Math.min(useMarkSize(440), 320);
  // Tarjeta y botones comparten ancho: en el móvil, el de la columna.
  const cardSize = Math.min(useWindowDimensions().width - 2 * space.xl, 360);
  const [sharing, setSharing] = useState(false);
  const s = t.stats;
  const { data: group, loading, error, reload } = useGroup(id);
  const ledger = useLedger(id);
  const current = monthOf(isoDate(new Date()));
  const [month, setMonth] = useState(mes && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(mes) && mes <= current ? mes : current);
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
    setSharing(true);
    try {
      if (!(await shareCardImage(cardRef, card))) toast({ message: s.card.failed });
    } catch {
      toast({ message: s.card.failed });
    } finally {
      setSharing(false);
    }
  }

  async function share() {
    const sum = shareableSummary(stats, settled);
    const top = sum.top.map((c) => `${categoryLabel(c.category).toLowerCase()} ${percentText(c.percent)}`).join(', ');
    try {
      const how = await shareOrCopy(s.summary(monthLabel(sum.month), sum.count, top, sum.settled));
      if (how === 'copied') toast({ message: s.card.copied });
    } catch {
      toast({ message: s.card.textFailed });
    }
  }

  const other = stats.count === 0 ? lastMonthWithExpenses(ledger.data.expenses, month) : null;
  const main = stats.byCategory[0];
  const rest = main ? stats.totalCents - main.cents : 0;

  return (
    <Screen title={s.title}>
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

      {full ? (
        <>
          <View>
            <Text variant="label" tone="muted">
              {s.total}
            </Text>
            <AnimatedAmount cents={stats.totalCents} currency={currency} variant="hero" figure />
            <Text tone="muted">
              {[s.countLine(stats.count), stats.pendingCount > 0 ? s.pending(stats.pendingCount) : null]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>

          {/* En qué se va más, con su proporción exacta frente al resto del mes. */}
          {main ? (
            <View style={styles.circle}>
              <LivingMark
                size={size}
                fraction={hidden ? 0.5 : shareFraction(rest, stats.totalCents)}
                open={0}
                top={{
                  label: `${s.rest}: ${money(rest, currency)}`,
                  children: <BarFace label={s.rest} cents={rest} currency={currency as CurrencyCode} />,
                }}
                bottom={{
                  label: `${s.main}: ${categoryLabel(main.category)}, ${money(main.cents, currency)}`,
                  children: (
                    <BarFace label={s.main} word={categoryLabel(main.category)} line={money(main.cents, currency)} />
                  ),
                }}
              />
            </View>
          ) : null}
        </>
      ) : null}

      {stats.count === 0 ? (
        <EmptyState
          title={monthLabel(month)}
          body={s.empty}
          action={other ? { label: s.goTo(monthLabel(other)), onPress: () => setMonth(other) } : undefined}
        />
      ) : full ? (
        <>
          <Section label={s.byCategory} inset>
            <View style={styles.gap}>
              {stats.byCategory.map((c) => (
                <View key={c.category} style={styles.gapSm}>
                  <View style={styles.row}>
                    <CategoryIcon name={c.category} color={colors.primary} />
                    <Text style={styles.flex}>{categoryLabel(c.category)}</Text>
                    {/* Los porcentajes ruedan al cambiar de mes (cuentakilómetros). */}
                    <Odometer cents={0} text={percentText(c.percent)} variant="caption" />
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
            </View>
          </Section>

          <Section label={s.paidBy} inset>
            <View style={styles.gap}>
              {payers.map(([mid, cents]) => (
                <View key={mid} style={styles.row}>
                  <Text style={styles.flex}>{nameOf(mid)}</Text>
                  <Text variant="amount">{money(cents, currency)}</Text>
                </View>
              ))}
            </View>
          </Section>
        </>
      ) : null}

      {full ? (
        <Section label={s.trend} inset>
          <View style={styles.gap}>
            {trend.map((m) => (
              <View key={m.month} style={styles.row}>
                <Text variant="caption" style={styles.trendLabel}>
                  {monthLabel(m.month)}
                </Text>
                <View
                  style={[styles.track, styles.flex, { backgroundColor: colors.surfaceMuted }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants">
                  <BarFill ratio={m.cents / maxTrend} color={m.month === month ? colors.accent : colors.barSoft} />
                </View>
                <Text variant="caption" style={styles.trendAmount}>
                  {money(m.cents, currency)}
                </Text>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {/* En coparentalidad no hay resumen festivo: solo las cifras. */}
      {group.kind !== 'coparentalidad' && ledger.data.expenses.length > 0 ? (
        <ListRow
          icon="informe"
          label={s.year.open}
          hint={s.year.openHint}
          onPress={() => router.push({ pathname: '/grupos/[id]/anual', params: { id: group.id } })}
        />
      ) : null}

      {/* Sin gastos no hay nada que compartir: el apartado no sale, en vez de dejar botones que no responden. */}
      {stats.count > 0 ? (
        <Section label={s.card.title} inset>
          <Text variant="caption" tone="muted">
            {s.shareHint}
          </Text>
          <View style={[styles.share, { width: cardSize }]}>
            {/* El filo va fuera de la tarjeta: la separa del fondo claro y no sale en la imagen. */}
            <View style={[styles.edge, { borderColor: colors.border, borderRadius: (22 * cardSize) / 320 }]}>
              <ShareCard ref={cardRef} text={card} size={cardSize - 2} />
            </View>
            <View style={styles.actions}>
              <Button label={s.card.shareImage} loading={sharing} onPress={() => void shareImage()} />
              <Button label={s.card.shareText} variant="ghost" onPress={() => void share()} />
            </View>
          </View>
        </Section>
      ) : null}

      {full ? null : (
        <Section label={t.premium.features.stats} inset>
          <Text tone="muted">{t.premium.gateBody}</Text>
          <Button
            label={t.premium.seePass}
            variant="secondary"
            onPress={() => router.push({ pathname: '/grupos/[id]/premium', params: { id: group.id } })}
          />
        </Section>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  share: { alignSelf: 'center', gap: space.lg },
  edge: { borderWidth: 1, overflow: 'hidden' },
  actions: { gap: space.sm },
  circle: { alignItems: 'center' },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  monthLabel: { flex: 1, textAlign: 'center' },
  gap: { gap: space.md },
  gapSm: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  track: { height: 8, borderRadius: radius.md, overflow: 'hidden' },
  // Cabe «septiembre 2026» en una línea.
  trendLabel: { width: 116 },
  trendAmount: { width: 84, textAlign: 'right', fontVariant: ['tabular-nums'] },
});

export default function GroupStatsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GroupStats full={useGroupBilling(id).premium} />;
}
