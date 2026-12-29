import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { BarFill, Rule, Text } from '@/components/ui';
import { Line } from '@/features/home/parts';
import { t } from '@/i18n';
import { useMotionAllowed } from '@/lib/motion';
import { motion, radius, space, touchTarget, useTheme } from '@/theme';

import { itemHref } from './calendar';
import type { Item } from './types';

export type Money = (cents: number, currency?: string) => string;
export const openItem = (i: Parameters<typeof itemHref>[0]) => router.push(itemHref(i) as never);

/** Una cifra que se abre y enseña de qué está hecha. */
export function Figure({
  title,
  amount,
  count,
  color,
  children,
}: {
  title: string;
  amount: string;
  count: number;
  /** El color de su barra en el símbolo. */
  color?: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const ok = useMotionAllowed();
  const turn = useSharedValue(0);
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 90}deg` }] }));
  const r = t.personal.rows;
  const detail = count ? r.count(count) : r.none;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${amount}, ${detail}`}
        accessibilityState={{ expanded: open, disabled: !count }}
        aria-expanded={open}
        disabled={!count}
        onPress={() => {
          turn.set(withTiming(open ? 0 : 1, { duration: ok ? motion.fast : 0 }));
          setOpen(!open);
        }}
        style={({ pressed }) => [styles.figure, pressed ? styles.pressed : null]}>
        <View
          style={[styles.dot, { backgroundColor: color ?? 'transparent', borderColor: color ?? colors.textMuted }]}
        />
        <Text variant="bodyStrong" style={styles.flex}>
          {title}
        </Text>
        <Text variant="amount">{amount}</Text>
        <Animated.View style={[styles.arrow, arrow, count ? null : styles.none]}>
          <Svg width={16} height={16} viewBox="0 0 20 20">
            <Path
              d="M7.5 4.5L13 10l-5.5 5.5"
              stroke={colors.textMuted}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </Animated.View>
      </Pressable>
      {open ? <View style={styles.inside}>{children}</View> : null}
      <Rule />
    </View>
  );
}

export function ItemLine({ item: i, day, money }: { item: Item; day: string; money: Money }) {
  const amount = i.cents ? money(i.cents, i.currency) : t.personal.rows.noShow;
  return (
    <Line
      title={i.title}
      detail={day}
      amount={amount}
      label={[i.title, amount, day].join(', ')}
      onPress={() => openItem(i)}
    />
  );
}

/** Barra fina con su texto para el lector de pantalla. Tapada en modo discreto. */
export function Track({
  ratio,
  color,
  label,
  hidden,
  height = 10,
}: {
  ratio: number;
  color: string;
  label: string;
  hidden: boolean;
  height?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: hidden ? 0 : Math.min(100, Math.round(ratio * 100)) }}
      style={[styles.track, { height, backgroundColor: colors.surfaceMuted }]}>
      <BarFill ratio={hidden ? 0 : ratio} color={color} height={height} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  figure: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5 },
  arrow: { width: 16, height: 16 },
  none: { opacity: 0 },
  inside: { paddingLeft: space.xl, paddingBottom: space.sm, minHeight: touchTarget },
  track: { borderRadius: radius.pill, overflow: 'hidden' },
  pressed: { opacity: 0.6 },
});
