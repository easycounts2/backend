import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BrandIcon, type BrandIconName } from '@/components/BrandIcon';
import { Rule, Text } from '@/components/ui';
import { awaitingMe } from '@/features/expenses/bulk';
import { categoryLabel } from '@/features/expenses/categories';
import type { Ledger } from '@/features/expenses/hooks';
import type { Group } from '@/features/groups/types';
import { budgetProgress } from '@/features/planning/rules';
import { percentText, t } from '@/i18n';
import { radius, space, useTheme } from '@/theme';

import { byCategory, byDay, comingReceipts, goalPercent, inPeriod, lastDay, shiftMonth } from './month';
import { type SignalKey, templateOf } from './template';
import type { Extras } from './useExtras';
import { dayWords, whole } from './words';

export interface Signal {
  label: string;
  title: string;
  detail: string;
  icon: BrandIconName;
  /** Espera tu decisión: es la única fila con color. */
  hot?: boolean;
  onPress: () => void;
}

interface Facts {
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
type Said = { label?: string; title: string; detail: string; hot?: boolean } | null;

/** Lo que espera una decisión: la tuya o, si no, la de los demás sobre lo que apuntaste tú. */
export function decideSignal({ group, ledger, me, userId, money }: Facts): Said {
  const c = t.home.cards;
  if (group.archived_at) return null;
  const wait = awaitingMe(ledger.expenses, me);
  if (!wait.length) {
    const out = ledger.expenses.filter((e) => e.status === 'pending' && e.created_by === userId).length;
    return out ? { label: c.sent, title: c.expenses(out), detail: c.waiting(out) } : null;
  }
  const sum = money(wait.reduce((a, e) => a + e.amount_cents, 0));
  const authors = [...new Set(wait.map((e) => e.created_by))];
  const author = authors.length === 1 ? group.members.find((m) => m.user_id && m.user_id === authors[0]) : null;
  return { title: c.expenses(wait.length), detail: author ? c.from(sum, author.display_name) : sum, hot: true };
}

/** Qué dice cada fila. Null: no hay nada que contar. Si algo no se ha podido leer, lo dice en vez de callar. */
export function signalFor(key: SignalKey, p: Facts): Said {
  const { group, ledger, extras, me, today, month, money, nameOf } = p;
  const c = t.home.cards;
  const unknown = { title: c.unknown, detail: c.unknownHint };
  switch (key) {
    case 'receipt': {
      if (!extras.rules) return unknown;
      const live = new Set(group.members.filter((m) => !m.left_at).map((m) => m.id));
      const next = comingReceipts(extras.rules, live, me, lastDay(shiftMonth(month, 1)))[0];
      if (!next) return null;
      const who = next.payer === me ? c.youPay : c.pays(nameOf(next.payer));
      return { title: next.name, detail: `${dayWords(next.date, today)} · ${who}` };
    }
    case 'goal': {
      if (!extras.goals) return unknown;
      const g = extras.goals.find((x) => x.saved_cents < x.target_cents) ?? extras.goals[0];
      if (!g) return null;
      return {
        title: c.goalAt(g.name, percentText(goalPercent(g.saved_cents, g.target_cents))),
        detail: c.of(whole(money(g.saved_cents)), whole(money(g.target_cents))),
      };
    }
    case 'permissions': {
      const n = ledger.preapprovals.filter((x) => x.status === 'pending' && x.requested_by_member !== me).length;
      return n ? { title: c.permissionsN(n), detail: c.permissionsHint } : null;
    }
    case 'budget': {
      if (!extras.budgets) return unknown;
      const b = budgetProgress(extras.budgets, ledger.expenses, month)[0];
      if (!b) return null;
      return {
        title: percentText(Math.floor(b.ratio * 100)),
        detail: c.of(whole(money(b.spentCents)), whole(money(b.budget.amount_cents))),
      };
    }
    case 'day': {
      const day = byDay(ledger.expenses).find((d) => d.cents > 0 && d.date <= today);
      if (!day) return null;
      const n = day.expenses.filter((e) => e.status === 'accepted').length;
      return day.date === today
        ? { title: money(day.cents), detail: c.expenses(n) }
        : { label: c.dayLast, title: money(day.cents), detail: `${dayWords(day.date, today)} · ${c.expenses(n)}` };
    }
    case 'spend': {
      const top = byCategory(inPeriod(ledger.expenses, templateOf(group.kind).period === 'month' ? month : null))[0];
      return top ? { title: categoryLabel(top.category), detail: money(top.cents) } : null;
    }
  }
}

const ICON: Record<SignalKey, BrandIconName> = {
  receipt: 'recurrente',
  goal: 'meta',
  permissions: 'aprobar',
  budget: 'ticket',
  day: 'evento',
  spend: 'ticket',
};

/** Las filas de un grupo, en orden: primero lo que te espera y luego lo propio de su tipo. */
export function groupSignals(facts: Facts, guest: boolean, open: Record<SignalKey | 'decide', () => void>): Signal[] {
  const c = t.home.cards;
  const first = decideSignal(facts);
  const own = templateOf(facts.group.kind)
    .signals.filter((k) => !(guest && k === 'goal'))
    .flatMap((k) => {
      const said = signalFor(k, facts);
      return said ? [{ label: c[k], icon: ICON[k], onPress: open[k], ...said }] : [];
    });
  return [
    ...(first ? [{ label: c.decide, icon: 'aprobar' as const, onPress: open.decide, ...first }] : []),
    ...own,
  ] as Signal[];
}

/** Pocas filas en una sola pieza: qué, cuánto y a dónde lleva. Sin nada que decir, no está. */
export function Signals({ rows }: { rows: readonly Signal[] }) {
  const { colors, scheme } = useTheme();
  // En un móvil estrecho o con la letra grande, el detalle baja: al lado partía el título por la mitad.
  const { width, fontScale } = useWindowDimensions();
  const tight = width < 360 || fontScale > 1.3;
  if (!rows.length) return null;
  const said = (detail: string, hot?: boolean) => (
    <Text variant="caption" tone={hot ? 'default' : 'muted'} style={tight ? null : styles.right}>
      {detail}
    </Text>
  );
  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: colors.surface, borderColor: scheme === 'light' ? colors.surface : colors.border },
      ]}>
      {rows.map(({ label, title, detail, icon, hot, onPress }, i) => (
        <View key={label}>
          {i && !rows[i - 1].hot ? (
            <View style={styles.rule}>
              <Rule />
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}. ${title}. ${detail}`}
            onPress={onPress}
            style={({ pressed }) => [
              styles.row,
              hot ? { backgroundColor: colors.tint } : null,
              { opacity: pressed ? 0.6 : 1 },
            ]}>
            <BrandIcon name={icon} color={hot ? colors.text : colors.bar} size={22} />
            <View style={styles.what}>
              <Text variant="caption" tone={hot ? 'default' : 'muted'} numberOfLines={2}>
                {label}
              </Text>
              <Text variant="bodyStrong" numberOfLines={2}>
                {title}
              </Text>
              {tight ? said(detail, hot) : null}
            </View>
            {tight ? null : <View style={styles.detail}>{said(detail, hot)}</View>}
            <Chevron color={hot ? colors.text : colors.textMuted} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function Chevron({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 20 20" aria-hidden>
      <Path d="M8 4.5l5.5 5.5L8 15.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.panel, borderWidth: 1, overflow: 'hidden' },
  rule: { paddingHorizontal: space.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  what: { flex: 1, minWidth: 0 },
  detail: { flexShrink: 1, maxWidth: '46%' },
  right: { textAlign: 'right' },
});
