import { type PropsWithChildren, type RefObject, useEffect, useRef } from 'react';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useMotionAllowed } from '@/lib/motion';
import { flightSpring, motion } from '@/theme';

/** Desde aquí, soltar pasa de periodo. */
const ENOUGH = 56;

/**
 * El periodo sigue el dedo de lado y, al soltar, pasa al de al lado o vuelve a su sitio. Con las flechas entra por el
 * lado hacia el que se va. Con movimiento reducido, solo un fundido.
 */
export function Swipe({
  id,
  busyRef,
  onPrev,
  onNext,
  children,
}: PropsWithChildren<{
  id: string;
  /** Mientras se arrastra: en la web, soltar encima de un día también cuenta como tocarlo, y no lo es. */
  busyRef: RefObject<boolean>;
  onPrev?: () => void;
  onNext?: () => void;
}>) {
  const ok = useMotionAllowed();
  const x = useSharedValue(0);
  const seen = useSharedValue(1);
  const before = useRef(id);
  useEffect(() => {
    if (before.current === id) return;
    const side = id > before.current ? 1 : -1;
    before.current = id;
    seen.set(0);
    seen.set(withTiming(1, { duration: ok ? motion.base : motion.reduced }));
    if (!ok) return;
    x.set(side * 36);
    x.set(withSpring(0, flightSpring));
  }, [id, ok, seen, x]);
  const go = (by: number) => (by < 0 ? onPrev : onNext)?.();
  const hold = () => {
    busyRef.current = true;
  };
  const free = () => {
    setTimeout(() => (busyRef.current = false), 60);
  };
  const [canPrev, canNext] = [!!onPrev, !!onNext];
  const pan = usePanGesture({
    // Solo de lado: en vertical, la pantalla se desplaza como siempre.
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onActivate: () => {
      'worklet';
      scheduleOnRN(hold);
    },
    onUpdate: (e) => {
      'worklet';
      const open = e.translationX > 0 ? canPrev : canNext;
      if (ok) x.set(e.translationX * (open ? 0.6 : 0.15));
    },
    onDeactivate: (e) => {
      'worklet';
      scheduleOnRN(free);
      const by = e.translationX > ENOUGH && canPrev ? -1 : e.translationX < -ENOUGH && canNext ? 1 : 0;
      if (by) scheduleOnRN(go, by);
      else x.set(withSpring(0, flightSpring));
    },
  });
  const style = useAnimatedStyle(() => ({ opacity: seen.get(), transform: [{ translateX: x.get() }] }));
  return (
    <GestureHandlerRootView>
      <GestureDetector gesture={pan} touchAction="pan-y">
        <Animated.View style={style}>{children}</Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}
