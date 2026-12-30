import { type ComponentRef, type ReactNode, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AnimatedAmount, Text } from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import type { Expense } from '@/features/expenses/types';
import { needsMyDecision } from '@/features/expenses/rules';
import { t } from '@/i18n';
import { useMoney } from '@/lib/discreet';
import { fonts, radius, space, touchTarget, useTheme } from '@/theme';

import { fitFigure } from './fit';

/** Cifra protagonista: entera en una línea y contando hasta su nuevo valor cuando cambia. */
export function AnimatedFigure({
  cents,
  currency,
  room,
  color,
  max,
}: {
  cents: number;
  currency: string;
  /** Ancho disponible, en puntos. */
  room: number;
  color?: string;
  max?: number;
}) {
  const show = useMoney();
  const size = fitFigure(show(cents, currency), room, max);
  return (
    <AnimatedAmount
      cents={cents}
      currency={currency as CurrencyCode}
      variant="hero"
      figure
      style={[
        { fontSize: size, lineHeight: Math.round(size * 1.1), letterSpacing: -size * 0.04 },
        color ? { color } : null,
      ]}
    />
  );
}

const FACE = 36;
/** Quiénes, en círculos que se tocan: tú en azul, las demás personas en cielo. Si no caben, cuántas más. */
export function Faces({ names, max = 3, size = FACE }: { names: readonly string[]; max?: number; size?: number }) {
  const { colors } = useTheme();
  const fit = names.length > max ? max - 1 : max;
  const circles = [...names.slice(0, fit), ...(names.length > max ? [t.groups.card.more(names.length - fit)] : [])];
  return (
    <View style={styles.faces} accessible accessibilityLabel={t.home.people(names.join(', '))}>
      {circles.map((name, i) => (
        <View
          key={`${i}${name}`}
          style={[
            styles.face,
            { width: size, height: size, borderRadius: size / 2 },
            { backgroundColor: i ? colors.barSoft : colors.bar, borderColor: colors.background },
            i ? styles.overlap : null,
          ]}>
          <Text
            style={[styles.initial, size < FACE ? styles.small : null, { color: i ? colors.onBarSoft : colors.onBar }]}
            maxFontSizeMultiplier={1}
            numberOfLines={1}>
            {i === 0 || i >= fit ? name : [...name.trim()][0]?.toUpperCase()}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Pestañas de texto con la abierta subrayada en azul. Si no caben, se deslizan. */
export function TabStrip<K extends string>({
  tabs,
  open,
  onOpen,
}: {
  tabs: readonly { key: K; label: string }[];
  open: K;
  onOpen: (key: K) => void;
}) {
  const { colors } = useTheme();
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const spots = useRef<Partial<Record<K, number>>>({});
  // La abierta siempre se ve entera, aunque en un móvil estrecho no quepan todas.
  const show = (key: K) => {
    const x = spots.current[key];
    if (x !== undefined) strip.current?.scrollTo({ x: Math.max(0, x - touchTarget), animated: false });
  };
  return (
    <View style={[styles.strip, { borderBottomColor: colors.border }]}>
      <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        <View accessibilityRole="tablist" style={[styles.tabRow, tabs.length < 4 ? styles.few : null]}>
          {tabs.map(({ key, label }) => {
            const on = key === open;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                aria-selected={on}
                accessibilityLabel={label}
                onLayout={(e) => {
                  spots.current[key] = e.nativeEvent.layout.x;
                  if (on) show(key);
                }}
                onPress={() => {
                  show(key);
                  onOpen(key);
                }}
                style={({ pressed }) => [styles.tab, pressed ? styles.pressed : null]}>
                <Text
                  style={[styles.tabName, { fontFamily: on ? fonts.semibold : fonts.regular }]}
                  tone={on ? 'default' : 'muted'}>
                  {label}
                </Text>
                <View style={[styles.under, { backgroundColor: on ? colors.bar : 'transparent' }]} />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

/** Mes con flechas. Sin `next`, no se pasa de ahí. */
export function MonthNav({ label, onPrev, onNext }: { label: string; onPrev?: () => void; onNext?: () => void }) {
  const { colors } = useTheme();
  const arrow = (d: string, name: string, go?: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled: !go }}
      disabled={!go}
      onPress={go}
      style={({ pressed }) => [styles.arrow, { opacity: go ? (pressed ? 0.6 : 1) : 0.3 }]}>
      <Svg width={20} height={20} viewBox="0 0 20 20">
        <Path d={d} stroke={colors.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </Pressable>
  );
  return (
    <View style={styles.month}>
      {arrow('M12 4.5L6.5 10l5.5 5.5', t.home.month.previous, onPrev)}
      <Text variant="bodyStrong" style={styles.monthName} accessibilityLiveRegion="polite">
        {label}
      </Text>
      {arrow('M8 4.5l5.5 5.5L8 15.5', t.home.month.next, onNext)}
    </View>
  );
}

/** Dos opciones en píldora: la elegida, en noche. */
export function Segment<K extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: K; label: string }[];
  value: K;
  onChange: (v: K) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.segment, { backgroundColor: colors.surfaceMuted }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [
              styles.option,
              on ? { backgroundColor: colors.primary } : null,
              pressed ? styles.pressed : null,
            ]}>
            <Text variant="bodyStrong" numberOfLines={1} style={{ color: on ? colors.onPrimary : colors.text }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Fila de dos líneas: qué y cuándo a la izquierda; cuánto y en qué punto a la derecha. */
export function Line({
  lead,
  title,
  detail,
  amount,
  side,
  label,
  struck,
  onPress,
}: {
  lead?: ReactNode;
  title: string;
  detail: string;
  amount?: string;
  side?: ReactNode;
  /** Lo que lee el lector de pantalla. */
  label: string;
  struck?: boolean;
  onPress?: () => void;
}) {
  const body = (
    <>
      {lead}
      <View style={styles.lineText}>
        <Text variant="bodyStrong" numberOfLines={2} style={struck ? styles.struck : undefined}>
          {title}
        </Text>
        <Text variant="caption" tone="muted">
          {detail}
        </Text>
      </View>
      {amount || side ? (
        <View style={styles.lineSide}>
          {amount ? <Text variant="amount">{amount}</Text> : null}
          {side}
        </View>
      ) : null}
    </>
  );
  if (!onPress)
    return (
      <View style={styles.line} accessible accessibilityLabel={label}>
        {body}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.line, pressed ? styles.pressed : null]}>
      {body}
    </Pressable>
  );
}

export function Pill({ label, strong }: { label: string; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: strong ? colors.barSoft : colors.surfaceMuted }]}>
      <Text
        style={[styles.pillText, { color: strong ? colors.onBarSoft : colors.textMuted }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.5}>
        {label}
      </Text>
    </View>
  );
}

/** Un gasto y en qué punto está. */
export function ExpenseLine({
  expense: e,
  me,
  detail,
  lead,
  onPress,
}: {
  expense: Expense;
  me: string | null | undefined;
  detail: string;
  lead?: ReactNode;
  onPress: () => void;
}) {
  const money = useMoney();
  const mine = needsMyDecision(e, me);
  const status = t.home.status[e.status === 'pending' && mine ? 'mine' : e.status];
  const amount = money(e.amount_cents, e.currency);
  return (
    <Line
      lead={lead}
      title={e.description}
      detail={detail}
      amount={amount}
      // Aceptado es lo normal: solo se marca lo que aún no cuenta.
      side={e.status === 'accepted' ? null : <Pill label={status} strong={mine} />}
      struck={e.status === 'rejected'}
      label={[e.description, amount, detail, status].join(', ')}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  faces: { flexDirection: 'row' },
  face: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlap: { marginLeft: -6 },
  initial: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  small: { fontSize: 11, lineHeight: 14 },
  strip: { borderBottomWidth: 1 },
  tabs: { flexGrow: 1 },
  tabRow: { flexDirection: 'row', flexGrow: 1, justifyContent: 'space-between', gap: space.sm },
  // Con dos o tres, juntas a la izquierda: repartidas parecen piezas sueltas.
  few: { justifyContent: 'flex-start', gap: space.xxl },
  tab: { minWidth: touchTarget, minHeight: touchTarget, justifyContent: 'center', paddingTop: space.xs },
  tabName: { textAlign: 'center' },
  under: { height: 3, borderRadius: 2, marginTop: space.sm },
  month: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthName: { flex: 1, textAlign: 'center' },
  arrow: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', borderRadius: radius.pill, padding: space.xs },
  option: {
    flex: 1,
    minHeight: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 72, paddingVertical: space.md },
  lineText: { flex: 1, minWidth: 0, gap: 2 },
  lineSide: { alignItems: 'flex-end', gap: space.xs },
  struck: { textDecorationLine: 'line-through' },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  pressed: { opacity: 0.6 },
});
