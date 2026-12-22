import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useMotionAllowed } from '@/lib/motion';
import { curves, motion, useTheme } from '@/theme';

type Go = (navigate: () => void, e?: GestureResponderEvent) => void;

const CircleContext = createContext<Go>((navigate) => navigate());

/**
 * Transición del círculo entre pantallas: desde el punto que se toca crece un círculo del color
 * del fondo, se cambia de pantalla cuando cubre todo y se desvanece. Solo transform y opacity.
 * Con «reducir movimiento» se navega sin animación.
 */
export function useCircleNavigate(): Go {
  return useContext(CircleContext);
}

export function circleRadiusToCover(x: number, y: number, w: number, h: number): number {
  return Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y));
}

export function CircleTransitionProvider({ children }: { children: React.ReactNode }) {
  const ok = useMotionAllowed();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const [origin, setOrigin] = useState<{ x: number; y: number; r: number } | null>(null);
  const busy = useRef(false);
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);

  const finish = useCallback(() => {
    busy.current = false;
    setOrigin(null);
  }, []);

  const go = useCallback<Go>(
    (navigate, e) => {
      if (!ok || busy.current) {
        navigate();
        return;
      }
      busy.current = true;
      const x = e?.nativeEvent.pageX ?? width / 2;
      const y = e?.nativeEvent.pageY ?? height / 2;
      setOrigin({ x, y, r: circleRadiusToCover(x, y, width, height) });
      scale.set(0);
      opacity.set(1);
      const [a, b, c, d] = curves.reparto;
      scale.set(
        withTiming(1, { duration: motion.base, easing: Easing.bezier(a, b, c, d) }, (done) => {
          if (!done) return;
          runOnJS(navigate)();
          opacity.set(
            withTiming(0, { duration: motion.base }, (end) => {
              if (end) runOnJS(finish)();
            }),
          );
        }),
      );
    },
    [ok, width, height, scale, opacity, finish],
  );

  const style = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ scale: scale.get() }] }));
  const value = useMemo(() => go, [go]);

  return (
    <CircleContext.Provider value={value}>
      {children}
      {origin ? (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.circle,
            {
              backgroundColor: colors.background,
              left: origin.x - origin.r,
              top: origin.y - origin.r,
              width: origin.r * 2,
              height: origin.r * 2,
              borderRadius: origin.r,
            },
            style,
          ]}
        />
      ) : null}
    </CircleContext.Provider>
  );
}

const styles = StyleSheet.create({ circle: { position: 'absolute', zIndex: 1000 } });
