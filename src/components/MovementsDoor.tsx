import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { BANK_READY } from '@/features/bank/available';
import { t } from '@/i18n';
import { useMotionAllowed } from '@/lib/motion';
import { flightSpring, glass, useTheme } from '@/theme';

import { Mark } from './brand';
import { Button } from './ui';

/** Lo justo para ver levantarse el botón antes de cambiar de pantalla. */
const OPENING = 130;
const LIFT = 10;

/**
 * La puerta a tus movimientos: el botón de siempre y casi transparente, al pie de lo que abre «+», donde luego está
 * «Guardar gasto». Al entrar se levanta; al volver, se posa en su sitio.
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
    <View>
      <Animated.View style={lift}>
        <Button
          label={m.title}
          accessibilityLabel={`${m.title}. ${BANK_READY ? m.door.bank : m.door.sample}`}
          tint={{ bg: g.pane, fg: colors.primary, border: g.edge }}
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
