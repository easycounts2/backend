import { router, useFocusEffect } from 'expo-router';
import { type ComponentRef, useCallback, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { BANK_READY } from '@/features/bank/available';
import { t } from '@/i18n';
import { useMotionAllowed } from '@/lib/motion';
import { curves, flightSpring, glass, motion, radius, space, touchShadow, useTheme } from '@/theme';

import { FlyBack, Mark, markPose, type MarkProps, takeOff, useLanding, visibleRect } from './brand';
import { Text } from './ui';

const DOOR = 'movimientos:puerta';
const ROOM = 'movimientos:dentro';
/** Lo justo para ver separarse las hojas antes de cambiar de pantalla. */
const OPENING = 130;
const AJAR = 0.3;
const HEIGHT = 76;
const BAR = 16;
const GAP = 12;
/** Lo que se separa cada hoja: hasta salir de la puerta, sin pasar nunca por detrás del texto. */
const PART = HEIGHT / 2;

/** Un símbolo que viaja entre la puerta y la pantalla: el mismo a los dos lados. */
function useTravelMark(id: string, mark: MarkProps) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const pose = () => {
    const at = visibleRect(box.current);
    return at && markPose(at, mark);
  };
  return { box, pose, away: useLanding(id, pose) };
}

/**
 * La puerta a tus movimientos. Las dos barras del logo son sus hojas, detrás de un cristal: se entreabren al apoyar el
 * dedo, se separan al entrar y se cierran al volver. El símbolo cruza contigo.
 */
export function MovementsDoor() {
  const { scheme } = useTheme();
  const g = glass[scheme];
  const ok = useMotionAllowed();
  const open = useSharedValue(ok ? 1 : 0);
  const scale = useSharedValue(1);
  const entering = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Solo la barra de arriba encendida: de momento, lo de dentro es solo tuyo.
  const mark: MarkProps = { size: 40, ring: g.ink, bar: g.bars, low: g.low };
  const { box, pose, away } = useTravelMark(DOOR, mark);
  const m = t.movements;
  const hint = BANK_READY ? m.door.bank : m.door.sample;

  useFocusEffect(
    useCallback(() => {
      entering.current = null;
      open.set(ok ? withSpring(0, flightSpring) : 0);
      return () => {
        if (entering.current) clearTimeout(entering.current);
      };
    }, [ok, open]),
  );

  const slide = (to: number) => {
    if (ok) open.set(withTiming(to, { duration: OPENING, easing: Easing.bezier(...curves.reparto) }));
  };
  const enter = () => {
    if (entering.current) return;
    slide(1);
    entering.current = setTimeout(
      () => {
        if (ok) takeOff(pose(), ROOM);
        router.push('/movimientos');
      },
      ok ? OPENING : 0,
    );
  };

  const press = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const top = useAnimatedStyle(() => ({ transform: [{ translateY: -open.get() * PART }] }));
  const low = useAnimatedStyle(() => ({ transform: [{ translateY: open.get() * PART }] }));
  const leaf = [styles.leaf, { backgroundColor: g.bars }];

  return (
    <Animated.View style={press}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${m.title}. ${hint}`}
        onPressIn={() => {
          slide(AJAR);
          if (ok) scale.set(withTiming(motion.pressScale, { duration: motion.fast }));
        }}
        onPressOut={() => {
          if (!entering.current) slide(0);
          if (ok) scale.set(withSpring(1, flightSpring));
        }}
        onPress={enter}
        style={[styles.door, { backgroundColor: g.room }]}>
        <Animated.View style={[leaf, styles.top, top]} />
        <Animated.View style={[leaf, styles.low, low]} />
        <View style={[styles.pane, { backgroundColor: g.pane, borderColor: g.edge, boxShadow: g.shine }]} />
        <View style={styles.row}>
          <View ref={box} collapsable={false} style={{ opacity: away ? 0 : 1 }}>
            <Mark {...mark} />
          </View>
          <View style={styles.words}>
            <Text variant="heading" style={{ color: g.ink }}>
              {m.title}
            </Text>
            <Text variant="caption" style={{ color: g.inkSoft }}>
              {hint}
            </Text>
          </View>
          <Svg width={24} height={24} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
            <Path
              d="M5 12h14M13 6l6 6-6 6"
              stroke={g.ink}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** El mismo símbolo, ya dentro de «Movimientos». Al salir vuelve a la puerta. */
export function MovementsMark() {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const mark: MarkProps = { size: 76, low: colors.border };
  const { box, pose, away } = useTravelMark(ROOM, mark);
  return (
    <>
      {ok ? <FlyBack to={DOOR} pose={pose} /> : null}
      <View ref={box} collapsable={false} style={{ opacity: away ? 0 : 1 }}>
        <Mark {...mark} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  door: { minHeight: HEIGHT, borderRadius: radius.pill, overflow: 'hidden', boxShadow: touchShadow },
  leaf: { position: 'absolute', width: '24%', right: -BAR / 2, height: BAR, borderRadius: BAR / 2, top: '50%' },
  top: { marginTop: -BAR - GAP / 2 },
  low: { marginTop: GAP / 2 },
  pane: { ...StyleSheet.absoluteFill, borderRadius: radius.pill, borderWidth: 1 },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.md,
    paddingLeft: space.lg + 2,
    paddingRight: space.xl,
  },
  words: { flex: 1 },
});
