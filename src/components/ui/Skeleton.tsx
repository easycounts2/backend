import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { t } from '@/i18n';
import { useMotionAllowed } from '@/lib/motion';
import { space, useTheme } from '@/theme';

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

/** Lista de carga: filas con la forma de las reales, para que nada «salte» al llegar los datos. */
export function SkeletonList({ rows = 3 }: { rows?: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t.common.loading}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.row, { borderBottomColor: colors.border }]}>
          <Skeleton width={44} height={44} round={22} />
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

/** Pantalla de carga: titular, el círculo en su sitio exacto (si lo lleva) y las primeras filas. */
export function ScreenSkeleton({ circle, rows = 3 }: { circle?: number; rows?: number }) {
  return (
    <View style={styles.screen}>
      <Skeleton width="62%" height={34} round={10} />
      {circle ? (
        <View style={styles.circle}>
          <Skeleton width={circle} height={circle} round={circle / 2} />
        </View>
      ) : null}
      <SkeletonList rows={rows} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { gap: space.xl },
  circle: { alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 76,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  lines: { flex: 1, gap: space.sm },
});
