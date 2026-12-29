import { Pressable, StyleSheet, View } from 'react-native';

import { BrandIcon, type BrandIconName } from '@/components/BrandIcon';
import { Skeleton, Text } from '@/components/ui';
import { awaitingMe } from '@/features/expenses/bulk';
import type { Ledger } from '@/features/expenses/hooks';
import { netOf } from '@/features/expenses/rules';
import type { Group } from '@/features/groups/types';
import { budgetProgress } from '@/features/planning/rules';
import { percentText, t } from '@/i18n';
import { radius, space, useTheme } from '@/theme';

import { comingReceipts, daysBetween, goalPercent, inPeriod, lastDay, shiftMonth, totals } from './month';
import { type CardKey, templateOf } from './template';
import type { Extras } from './useExtras';
import { dayWords, whole } from './words';

interface Card {
  title: string;
  detail: string;
  /** Lo que te espera: la única tarjeta con color. */
  hot?: boolean;
}

const ICON: Record<CardKey, BrandIconName> = {
  decide: 'aprobar',
  receipt: 'recurrente',
  review: 'acuerdo',
  goal: 'meta',
  permissions: 'aprobar',
  report: 'informe',
  balances: 'reparto',
  budget: 'ticket',
  share: 'ticket',
};

interface Props {
  group: Group;
  ledger: Ledger;
  extras: Extras;
  me: string | null | undefined;
  userId: string | null;
  today: string;
  month: string;
  money: (cents: number) => string;
  nameOf: (id: string) => string;
}

/** Qué dice cada tarjeta. Si algo no se ha podido leer, lo dice en vez de poner un cero. */
export function cardFor(key: CardKey, p: Props): Card {
  const { group, ledger, extras, me, today, month, money, nameOf } = p;
  const c = t.home.cards;
  const unknown = { title: c.unknown, detail: c.unknownHint };
  switch (key) {
    case 'decide': {
      const wait = group.archived_at ? [] : awaitingMe(ledger.expenses, me);
      if (!wait.length) {
        const out = ledger.expenses.filter((e) => e.status === 'pending' && e.created_by === p.userId).length;
        return { title: c.nothing, detail: out ? c.waiting(out) : c.allSeen };
      }
      const sum = money(wait.reduce((a, e) => a + e.amount_cents, 0));
      const authors = [...new Set(wait.map((e) => e.created_by))];
      const author = authors.length === 1 ? group.members.find((m) => m.user_id && m.user_id === authors[0]) : null;
      return { title: c.expenses(wait.length), detail: author ? c.from(sum, author.display_name) : sum, hot: true };
    }
    case 'receipt': {
      if (!extras.rules) return unknown;
      const live = new Set(group.members.filter((m) => !m.left_at).map((m) => m.id));
      const next = comingReceipts(extras.rules, live, me, lastDay(shiftMonth(month, 1)))[0];
      if (!next) return { title: c.noReceipt, detail: c.noReceiptHint };
      const who = next.payer === me ? c.youPay : c.pays(nameOf(next.payer));
      return { title: next.name, detail: `${dayWords(next.date, today)} · ${who}` };
    }
    case 'review': {
      const end = lastDay(month);
      const two = group.members.filter((m) => !m.left_at && m.role !== 'observer').length === 2;
      return { title: c.inDays(daysBetween(today, end)), detail: `${dayWords(end, today)}, ${two ? c.both : c.all}` };
    }
    case 'goal': {
      if (!extras.goals) return unknown;
      const g = extras.goals.find((x) => x.saved_cents < x.target_cents) ?? extras.goals[0];
      if (!g) return { title: c.goalNew, detail: c.goalNewHint };
      return {
        title: c.goalAt(g.name, percentText(goalPercent(g.saved_cents, g.target_cents))),
        detail: c.of(whole(money(g.saved_cents)), whole(money(g.target_cents))),
      };
    }
    case 'permissions': {
      const n = ledger.preapprovals.filter((x) => x.status === 'pending' && x.requested_by_member !== me).length;
      return { title: n ? c.permissionsN(n) : c.nothing, detail: c.permissionsHint };
    }
    case 'report':
      return { title: c.reportTitle, detail: c.reportHint };
    case 'balances': {
      if (!ledger.balances.length) return unknown;
      const net = netOf(ledger.balances, me);
      if (net) return { title: money(Math.abs(net)), detail: net > 0 ? c.inFavor : c.toPay };
      const square = ledger.balances.every((b) => !b.net_cents) && !ledger.expenses.some((e) => e.status === 'pending');
      return square ? { title: c.square, detail: c.squareHint } : { title: money(0), detail: c.evenHint };
    }
    case 'budget': {
      if (!extras.budgets) return unknown;
      const b = budgetProgress(extras.budgets, ledger.expenses, month)[0];
      if (!b) return { title: c.budgetNone, detail: c.budgetHint };
      return {
        title: percentText(Math.floor(b.ratio * 100)),
        detail: c.of(whole(money(b.spentCents)), whole(money(b.budget.amount_cents))),
      };
    }
    case 'share': {
      const sum = totals(inPeriod(ledger.expenses, templateOf(group.kind).period === 'month' ? month : null), me);
      return { title: money(sum.mine), detail: c.shareHint(money(sum.paid)) };
    }
  }
}

/** Cuatro tarjetas, dos por fila: lo que importa hoy, y cada una abre su sitio. */
export function Cards({
  keys,
  loading,
  onOpen,
  ...p
}: Props & { keys: readonly CardKey[]; loading: boolean; onOpen: (key: CardKey) => void }) {
  const { colors } = useTheme();
  const calm = p.group.kind === 'coparentalidad';
  return (
    <View style={styles.grid}>
      {keys.map((key) => {
        if (loading) return <Skeleton key={key} width="48%" height={132} round={radius.panel} />;
        const { title, detail, hot } = cardFor(key, p);
        // Entre dos casas, lo pendiente se ve sin levantar la voz.
        const bg = hot ? (calm ? colors.primarySoft : colors.primary) : colors.surface;
        const fg = hot && !calm ? colors.onPrimary : colors.text;
        const soft = hot ? fg : colors.textMuted;
        const label = t.home.cards[key];
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`${label}. ${title}. ${detail}`}
            onPress={() => onOpen(key)}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: bg, borderColor: hot ? bg : colors.border, opacity: pressed ? 0.7 : 1 },
            ]}>
            <View style={styles.top}>
              <BrandIcon name={ICON[key]} color={fg} size={20} />
              <Text variant="caption" style={[styles.fit, { color: soft }]} numberOfLines={2}>
                {label}
              </Text>
            </View>
            <View style={styles.what}>
              <Text variant="heading" style={{ color: fg }} numberOfLines={2}>
                {title}
              </Text>
              <Text variant="caption" style={{ color: soft }} numberOfLines={3}>
                {detail}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  card: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 0,
    minHeight: 132,
    borderRadius: radius.panel,
    borderWidth: 1,
    padding: space.lg,
    justifyContent: 'space-between',
    gap: space.lg,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  fit: { flex: 1 },
  what: { gap: 2 },
});
