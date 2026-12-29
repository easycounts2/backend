import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { BrandIcon, type BrandIconName } from '@/components/BrandIcon';
import { BarFill, Skeleton, Text } from '@/components/ui';
import { awaitingMe } from '@/features/expenses/bulk';
import type { Ledger } from '@/features/expenses/hooks';
import { categoryLabel } from '@/features/expenses/categories';
import { netOf } from '@/features/expenses/rules';
import type { Group } from '@/features/groups/types';
import { budgetProgress } from '@/features/planning/rules';
import { percentText, t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { radius, space, useTheme } from '@/theme';

import {
  byCategory,
  byDay,
  comingReceipts,
  daysBetween,
  goalPercent,
  inPeriod,
  lastDay,
  newestFirst,
  shiftMonth,
  totals,
} from './month';
import { type CardKey, templateOf } from './template';
import type { Extras } from './useExtras';
import { dayWords, whole } from './words';

interface Card {
  /** Si no es el de siempre: «Último día» cuando hoy no hay nada. */
  label?: string;
  title: string;
  detail: string;
  /** Mi parte del total, de 0 a 1: las dos barras de la marca, la mía arriba y la de los demás abajo. */
  mine?: number;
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
  day: 'evento',
  last: 'evento',
  spend: 'ticket',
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
  const period = () => inPeriod(ledger.expenses, templateOf(group.kind).period === 'month' ? month : null);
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
      const sum = totals(period(), me);
      return {
        title: money(sum.mine),
        detail: c.shareHint(money(sum.paid)),
        mine: sum.total > 0 ? sum.mine / sum.total : undefined,
      };
    }
    case 'day': {
      const day = byDay(ledger.expenses).find((d) => d.cents > 0 && d.date <= today);
      if (!day) return { label: c.day, title: c.dayNone, detail: c.dayNoneHint };
      const n = day.expenses.filter((e) => e.status === 'accepted').length;
      return day.date === today
        ? { title: money(day.cents), detail: c.expenses(n) }
        : { label: c.dayLast, title: money(day.cents), detail: `${dayWords(day.date, today)} · ${c.expenses(n)}` };
    }
    case 'last': {
      const e = ledger.expenses.filter((x) => x.status !== 'rejected').sort(newestFirst)[0];
      if (!e) return { title: c.lastNone, detail: c.lastNoneHint };
      return { title: e.description, detail: `${dayWords(e.spent_at, today)} · ${money(e.amount_cents)}` };
    }
    case 'spend': {
      const top = byCategory(period())[0];
      if (!top) return { title: c.spendNone, detail: c.spendNoneHint };
      return { title: categoryLabel(top.category), detail: money(top.cents) };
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
  const { colors, scheme } = useTheme();
  const { hidden } = useDiscreet();
  // Con 320 px, «Presupuesto» no cabe con el margen normal.
  const narrow = useWindowDimensions().width < 360;
  const calm = p.group.kind === 'coparentalidad';
  return (
    <View style={styles.grid}>
      {keys.map((key) => {
        if (loading) return <Skeleton key={key} width="48%" height={CARD} round={radius.panel} />;
        const { title, detail, hot, mine, label = t.home.cards[key] } = cardFor(key, p);
        // Entre dos casas, lo pendiente se ve sin levantar la voz.
        const bg = hot ? (calm ? colors.primarySoft : colors.primary) : colors.surface;
        const fg = hot && !calm ? colors.onPrimary : colors.text;
        const soft = hot ? fg : colors.textMuted;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`${label}. ${title}. ${detail}`}
            onPress={() => onOpen(key)}
            style={({ pressed }) => [
              styles.card,
              narrow ? styles.narrow : null,
              {
                backgroundColor: bg,
                borderColor: hot || scheme === 'light' ? bg : colors.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}>
            <View style={[styles.top, narrow ? styles.tight : null]}>
              <View style={styles.icon}>
                <BrandIcon name={ICON[key]} color={hot ? fg : colors.bar} size={20} />
              </View>
              <Text variant="caption" style={[styles.fit, { color: soft }]} numberOfLines={2}>
                {label}
              </Text>
            </View>
            {mine === undefined || hidden ? null : (
              <View style={styles.bars} aria-hidden>
                <View style={styles.bar}>
                  <BarFill ratio={mine} color={colors.bar} height={BAR} />
                </View>
                <View style={styles.bar}>
                  <BarFill ratio={1 - mine} color={colors.barSoft} height={BAR} />
                </View>
              </View>
            )}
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

const CARD = 148;
const BAR = 6;
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  card: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 0,
    minHeight: CARD,
    borderRadius: radius.panel,
    borderWidth: 1,
    padding: space.lg,
    justifyContent: 'space-between',
    gap: space.lg,
  },
  narrow: { padding: space.md },
  tight: { gap: space.xs },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // En 320 px el texto cede; el icono, no.
  icon: { flexShrink: 0 },
  fit: { flex: 1, minWidth: 0 },
  what: { gap: 2 },
  bars: { gap: 4 },
  bar: { borderRadius: radius.pill, overflow: 'hidden' },
});
