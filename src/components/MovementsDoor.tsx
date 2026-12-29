import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { BANK_READY } from '@/features/bank/available';
import { t } from '@/i18n';
import { useMotionAllowed } from '@/lib/motion';
import { flightSpring, glass, radius, space, useTheme } from '@/theme';

import { Mark } from './brand';
import { Button } from './ui';

/** Lo justo para ver levantarse el botón antes de cambiar de pantalla. */
const OPENING = 130;
const LIFT = 10;
/** Lo que ocupa abajo, para que la lista deje sitio. */
export const DOOR_SPACE = 48 + space.xl;

const web = Platform.OS === 'web';
const blur = (web ? { backdropFilter: 'blur(8px)' } : {}) as ViewStyle;

/**
 * La puerta a tus movimientos: el botón de siempre, al pie de lo que abre «+» y casi transparente, para que el
 * formulario se adivine por debajo. Al entrar se levanta; al volver, se posa en su sitio.
 */
export function MovementsDoor({ group }: { group?: string }) {
  const { colors, scheme } = useTheme();
  const g = glass[scheme];
  const ok = useMotionAllowed();
  const up = useSharedValue(0);
  const entering = useRef<ReturnType<typeof setTimeout> | null>(null);
  const m = t.movements;

  useFocusEffect(
    useCallback(() => {
      entering.current = null;
      up.set(ok ? withSpring(0, flightSpring) : 0);
      return () => {
        if (entering.current) clearTimeout(entering.current);
      };
    }, [ok, up]),
  );

  const enter = () => {
    if (entering.current) return;
    if (ok) up.set(withTiming(1, { duration: OPENING }));
    entering.current = setTimeout(
      () => router.push(group ? { pathname: '/movimientos', params: { group } } : '/movimientos'),
      ok ? OPENING : 0,
    );
  };
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: -LIFT * up.get() }] }));

  return (
    <View style={styles.foot}>
      <Animated.View style={[styles.column, lift]}>
        {/* El desenfoque va en una capa propia: el botón se anima y en Safari lo perdería a mitad. */}
        <View style={[styles.pane, blur, { backgroundColor: web ? g.pane : g.solid }]} />
        <Button
          label={m.title}
          accessibilityLabel={`${m.title}. ${BANK_READY ? m.door.bank : m.door.sample}`}
          tint={{ bg: 'transparent', fg: colors.primary, border: g.edge }}
          onPress={enter}
        />
      </Animated.View>
    </View>
  );
}

/** El símbolo de «Movimientos»: al entrar, sus barras llegan y se alinean. La de abajo, apagada: solo lo ves tú. */
export function MovementsMark() {
  const { colors } = useTheme();
  return <Mark size={76} low={colors.border} settle />;
}

const styles = StyleSheet.create({
  // A los lados del botón se sigue tocando la lista.
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: space.xl,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  column: { width: '100%', maxWidth: 560 - 2 * space.xl },
  pane: { ...StyleSheet.absoluteFill, borderRadius: radius.pill },
});
