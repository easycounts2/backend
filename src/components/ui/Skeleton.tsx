import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { t } from '@/i18n';
import { useMotionAllowed } from '@/lib/motion';
import { radius, space, useTheme } from '@/theme';

/** Bloque gris que late suavemente mientras carga. Quieto con "reducir movimiento". */
export function Skeleton({
  width = '100%',
  height = 14,
  round = 8,
}: {
  width?: DimensionValue;
  height?: number;
  round?: number;
}) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!ok) return;
    o.set(withRepeat(withTiming(0.45, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [ok, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View style={[{ width, height, borderRadius: round, backgroundColor: colors.surfaceMuted }, style]} />
  );
}

/** Lista de carga: filas con la forma de las tarjetas reales, para que nada "salte" al llegar los datos. */
export function SkeletonList({ rows = 3 }: { rows?: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t.common.loading} style={styles.list}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Skeleton width={40} height={40} round={20} />
          <View style={styles.lines}>
            <Skeleton width="60%" height={14} />
            <Skeleton width="35%" height={11} />
          </View>
          <Skeleton width={56} height={14} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderWidth: 1,
    borderRadius: radius.card,
  },
  lines: { flex: 1, gap: space.sm },
});
