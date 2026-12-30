import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSharedValue, withSpring } from 'react-native-reanimated';

import { barLengths, Fill } from '@/components/brand';
import { Text, useBringUp } from '@/components/ui';
import { t } from '@/i18n';
import { useMotionAllowed } from '@/lib/motion';
import { flightSpring, radius, space, touchTarget, useTheme } from '@/theme';

interface Props {
  open: boolean;
  onPress: () => void;
  /** Cómo está repartido ahora: «A partes iguales». */
  how: string;
  /** Tu parte, 0..1. */
  fraction: number;
  mine: { label: string; amount: string };
  rest: { label: string; amount: string };
  /** Con el reparto abierto, las barras grandes ya están debajo. */
  bars: boolean;
}

const BAR = 14;

/**
 * El reparto de un vistazo, y la puerta para cambiarlo: las dos barras del logo miden tu parte y la de los demás.
 */
export function SplitDoor({ open, onPress, how, fraction, mine, rest, bars }: Props) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const [width, setWidth] = useState(0);
  const lengths = barLengths(fraction);
  const top = useSharedValue(lengths.top);
  const low = useSharedValue(lengths.bottom);
  useEffect(() => {
    top.set(ok ? withSpring(lengths.top, flightSpring) : lengths.top);
    low.set(ok ? withSpring(lengths.bottom, flightSpring) : lengths.bottom);
  }, [ok, lengths.top, lengths.bottom, top, low]);
  const f = t.expenses.form;
  const self = useRef<ComponentRef<typeof View>>(null);
  const bringUp = useBringUp();
  return (
    <Pressable
      ref={self}
      accessibilityRole="button"
      accessibilityLabel={f.adjust}
      accessibilityHint={`${how}. ${mine.label}: ${mine.amount}. ${rest.label}: ${rest.amount}`}
      accessibilityState={{ expanded: open }}
      aria-expanded={open}
      onPress={() => {
        onPress();
        if (!open) bringUp(self);
      }}
      style={({ pressed }) => [styles.door, { backgroundColor: colors.primarySoft, opacity: pressed ? 0.8 : 1 }]}>
      <View style={styles.head}>
        <Text variant="bodyStrong" tone="primary">
          {f.adjust}
        </Text>
        <Text variant="caption" style={styles.how} numberOfLines={2}>
          {how}
        </Text>
        <Text variant="heading" tone="primary" aria-hidden importantForAccessibility="no">
          {open ? '−' : '+'}
        </Text>
      </View>
      {bars ? (
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.body}>
          <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.bars}>
            {width ? (
              <>
                <Fill width={width} h={BAR} long={top} color={colors.bar} />
                <Fill width={width} h={BAR} top={BAR + 6} long={low} color={colors.barSoft} />
              </>
            ) : null}
          </View>
          <View style={styles.words}>
            <Text variant="caption" style={styles.figures}>
              {mine.label} <Text variant="amount">{mine.amount}</Text>
            </Text>
            <Text variant="caption" style={styles.figures}>
              {rest.label} <Text variant="amount">{rest.amount}</Text>
            </Text>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  door: { borderRadius: radius.card, paddingHorizontal: space.lg, paddingVertical: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touchTarget },
  how: { flex: 1, textAlign: 'right' },
  body: { gap: space.md, paddingBottom: space.sm },
  bars: { height: BAR * 2 + 6 },
  words: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.lg },
  figures: { fontVariant: ['tabular-nums'] },
});
