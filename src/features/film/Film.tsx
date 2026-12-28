import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  type HostInstance,
  Platform,
  Pressable,
  StyleSheet,
  Text as RNText,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui';
import { WORDMARK } from '@/components/ui/wordmarkPath';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { useTopEdge } from '@/lib/topEdge';
import { brand, climaxSpring, curves, fonts, motion, space, touchTarget } from '@/theme';

import { filmBridge } from './bridge';
import { Line } from './Line';
import type { FilmOutcome } from './store';
import { Backdrop, FilmSymbol } from './Symbol';
import { coverRadius, FRAME, NAME, nameSize, SCENES, skipSecond, stage, SYMBOL, TIME } from './timeline';

const bez = (c: readonly number[]) => Easing.bezier(c[0], c[1], c[2], c[3]);
const linear = (ms: number) => ({ duration: ms, easing: Easing.linear });
const unit = (v: number, from: number, to: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (v - from) / (to - from)));
};
const out3 = (p: number) => {
  'worklet';
  return 1 - (1 - p) * (1 - p) * (1 - p);
};
const mix = (a: number, b: number, p: number) => {
  'worklet';
  return a + (b - a) * p;
};

/** greeting → scenes → end → leaving. Se puede pasar a `leaving` desde cualquiera. */
type Phase = 'greeting' | 'scenes' | 'end' | 'leaving';

interface Props {
  /** Nombre ya preparado para saludar; vacío si no lo sabemos. */
  name: string;
  replay?: boolean;
  /**
   * Símbolo de la pantalla que espera debajo: el de la película vuela hasta él. `d` es el diámetro de
   * su anillo y `out` lo que se sale su barra de abajo, en proporción al diámetro.
   */
  target?: { ref: { current: HostInstance | null }; d: number; out: number };
  onDone: (outcome: FilmOutcome) => void;
}

/** La película de introducción, dibujada en código con el símbolo de la app. Sin vídeo ni audio. */
export function Film({ name, replay = false, target, onDone }: Props) {
  const moving = useMotionAllowed();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { s, x, y } = stage(width, height);

  const [phase, setPhase] = useState<Phase>('greeting');
  const [scene, setScene] = useState(0);
  const [greeted, setGreeted] = useState(false);
  const [dark, setDark] = useState(false);
  const [focused, setFocused] = useState(false);

  const root = useRef<HostInstance>(null);
  const born = useRef(0);
  const phaseRef = useRef<Phase>('greeting');
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  // Relojes: todo el dibujo sale de estos números, en el hilo de interfaz.
  const clock = useSharedValue(moving ? 0 : TIME.greeting);
  const flood = useSharedValue(0);
  const tone = useSharedValue(0);
  const place = useSharedValue(0); // 0 saludo, 1 ideas, 2 cierre
  const part = useSharedValue(0.5);
  const out = useSharedValue(0);
  const hidden = useSharedValue(0);
  const end = useSharedValue(0);
  const fly = useSharedValue(0);
  const veil = useSharedValue(1);
  const progress = useSharedValue(0);
  const goal = useSharedValue({ x: 0, y: 0, r: 0 });

  const go = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  // ── Arranque ──────────────────────────────────────────────────────────────
  useEffect(() => {
    born.current = Date.now();
    track('intro_started', { film: 'native', replay });
    // Si el símbolo viene volando desde el registro, se espera a que llegue y no se vuelve a dibujar.
    const wait = moving ? filmBridge.handoff() : null;
    const from = wait === null ? 0 : TIME.drawn;
    const hold = wait ?? 0;
    clock.set(moving ? from : TIME.greeting);
    if (moving) clock.set(withDelay(hold, withTiming(60000, linear(60000 - from))));
    const lead = hold + TIME.greeting - from;
    progress.set(withTiming(1 / (SCENES + 2), linear(lead)));
    const id = setTimeout(() => setGreeted(true), lead);
    const relay = setTimeout(filmBridge.clear, hold + 60);
    return () => {
      clearTimeout(id);
      clearTimeout(relay);
      filmBridge.clear();
    };
    // Solo al montar: la película no se reinicia por un cambio de tamaño o de tema.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Cierre ────────────────────────────────────────────────────────────────
  const leave = useCallback(
    (how: 'completed' | 'skipped') => {
      if (phaseRef.current === 'leaving') return;
      go('leaving');
      if (how === 'completed') track('intro_completed', { film: 'native', replay });
      else track('intro_skipped', { film: 'native', replay, second: skipSecond(Date.now() - born.current) });
      cancelAnimation(flood);
      cancelAnimation(place);
      const finish = (ms: number) => setTimeout(() => doneRef.current(how), ms);
      const plain = () => {
        veil.set(withTiming(0, { duration: moving ? motion.base : motion.reduced }));
        finish(moving ? motion.base : motion.reduced);
      };
      if (!moving || !target?.ref.current || !root.current) return plain();
      root.current.measureInWindow((ox, oy) => {
        if (!target.ref.current) return plain();
        target.ref.current.measureInWindow((tx, ty, w, h) => {
          if (!w || !h) return plain();
          const r = target.d / 2;
          goal.set({ x: tx - ox + r, y: ty - oy + r, r });
          const quick = { duration: motion.base };
          part.set(withTiming(0.5, quick));
          hidden.set(withTiming(0, quick));
          tone.set(withTiming(0, quick));
          flood.set(withTiming(0, { duration: TIME.fly * 0.8, easing: bez(curves.velo) }));
          fly.set(withTiming(1, { duration: TIME.fly, easing: bez(curves.velo) }));
          finish(TIME.fly + 40);
        });
      });
    },
    [flood, fly, go, goal, hidden, moving, part, place, replay, target, tone, veil],
  );

  const beginEnd = useCallback(() => {
    if (phaseRef.current === 'end' || phaseRef.current === 'leaving') return;
    go('end');
    setDark(false);
    const ms = moving ? TIME.flood : 0;
    part.set(withTiming(0.5, { duration: ms }));
    hidden.set(withTiming(0, { duration: ms }));
    out.set(withTiming(0, { duration: ms }));
    // La noche vuelve a meterse en el anillo y queda el logo sobre papel.
    flood.set(withTiming(0, { duration: ms, easing: bez(curves.velo) }));
    tone.set(withDelay(ms * 0.45, withTiming(0, { duration: ms * 0.5 })));
    place.set(withTiming(2, { duration: ms * 1.3, easing: bez(curves.velo) }));
    end.set(moving ? withTiming(TIME.end, linear(TIME.end)) : TIME.end);
    progress.set(withTiming(1, linear(moving ? TIME.end : 0)));
  }, [end, flood, go, hidden, moving, out, part, place, progress, tone]);

  useEffect(() => {
    if (phase !== 'end' || !moving) return;
    const id = setTimeout(() => leave('completed'), TIME.end);
    return () => clearTimeout(id);
  }, [phase, moving, leave]);

  // ── Las cuatro ideas: cada una, un gesto de las barras ────────────────────
  const toScene = useCallback(
    (i: number) => {
      setScene(i);
      const soft = { duration: moving ? motion.slow : 0, easing: bez(curves.reparto) };
      if (i === 0) {
        // Descompensadas y, poco a poco, iguales: eso es repartir.
        part.set(moving ? 0.27 : 0.5);
        if (moving) part.set(withDelay(700, withSpring(0.5, climaxSpring)));
      }
      hidden.set(withTiming(i === 1 ? 1 : 0, soft));
      if (i === 2) out.set(withTiming(1, soft));
      else if (i === 3) {
        out.set(moving ? withDelay(260, withSpring(0, climaxSpring)) : 0);
        if (moving) setTimeout(() => haptic('aldia'), 420);
      } else out.set(withTiming(0, soft));
      go('scenes');
    },
    [go, hidden, moving, out, part],
  );

  const intoNight = useCallback(() => {
    const ms = moving ? TIME.flood : 0;
    flood.set(withTiming(1, { duration: ms, easing: bez(curves.velo) }));
    tone.set(withDelay(ms * 0.25, withTiming(1, { duration: ms * 0.45 })));
    place.set(withTiming(1, { duration: ms * 1.4, easing: bez(curves.velo) }));
    setTimeout(() => setDark(true), ms * 0.6);
    toScene(0);
  }, [flood, moving, place, toScene, tone]);

  useEffect(() => {
    if (phase !== 'greeting' || !greeted || !moving) return; // con movimiento reducido manda la persona
    const id = setTimeout(intoNight, 0);
    return () => clearTimeout(id);
  }, [greeted, intoNight, moving, phase]);

  useEffect(() => {
    if (phase !== 'scenes' || !moving) return;
    const ms = TIME.scene + (scene ? 0 : TIME.flood);
    progress.set(withTiming((scene + 2) / (SCENES + 2), linear(ms)));
    const id = setTimeout(() => (scene === SCENES - 1 ? beginEnd() : toScene(scene + 1)), ms);
    return () => clearTimeout(id);
  }, [phase, scene, moving, beginEnd, toScene, progress]);

  // Atrás (Android) y Escape (web) saltan. En web, el foco entra en la película al empezar.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      leave('skipped');
      return true;
    });
    if (Platform.OS !== 'web') return () => back.remove();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && leave('skipped');
    window.addEventListener('keydown', key);
    (root.current as unknown as HTMLElement | null)?.focus({ preventScroll: true });
    return () => {
      back.remove();
      window.removeEventListener('keydown', key);
    };
  }, [leave]);

  // Web: la barra del navegador y la franja de la hora acompañan al color de la escena.
  useTopEdge('film', phase === 'leaving' ? null : dark ? brand.noche : brand.papel);

  // (Cada estilo lee sus relojes directamente: en web, Reanimated solo se suscribe a lo que ve ahí.)
  // ── Dibujo ────────────────────────────────────────────────────────────────
  /** El símbolo es uno solo de principio a fin. Aquí, dónde está, en puntos de pantalla. */
  const pose = useDerivedValue(() => {
    const q = out3(unit(clock.get(), 800, 1300));
    const p = place.get();
    const [a, b, k] = p <= 1 ? [SYMBOL.greeting, SYMBOL.scene, p] : [SYMBOL.scene, SYMBOL.logo, p - 1];
    const at = (v: 'x' | 'y' | 'r') => (p === 0 ? mix(SYMBOL.drawn[v], SYMBOL.greeting[v], q) : mix(a[v], b[v], k));
    const f = fly.get();
    const g = goal.get();
    return {
      x: mix(x + at('x') * s, g.x, f),
      y: mix(y + at('y') * s, g.y, f) - Math.sin(Math.PI * f) * 24,
      r: mix(at('r') * s, g.r, f),
    };
  });
  const ring = useDerivedValue(() => out3(unit(clock.get(), 60, 620)));
  const bars = useDerivedValue(() => out3(unit(clock.get(), 220, 700)));

  const paper = useAnimatedStyle(() => ({ opacity: 1 - unit(fly.get(), 0.35, 0.95) }));
  const whole = useAnimatedStyle(() => ({ opacity: veil.get() }));
  // El disco va al tamaño que tapa la pantalla y se encoge: así su borde nunca se ve borroso.
  const cover = Math.hypot(width, height);
  const night = useAnimatedStyle(() => {
    const { x: cx, y: cy } = pose.get();
    const full = coverRadius(width, height, cx, cy);
    return {
      opacity: flood.get() > 0.001 ? 1 : 0,
      transform: [{ translateX: cx - cover }, { translateY: cy - cover }, { scale: (full * flood.get()) / cover }],
    };
  });
  const backdrop = useAnimatedStyle(() => ({
    opacity: 0.07 * tone.get() * (1 - fly.get()),
    transform: [{ rotate: `${clock.get() * -0.0035}deg` }],
  }));
  const hello = useAnimatedStyle(() => ({
    opacity: (1 - unit(flood.get(), 0, 0.35)) * (1 - unit(place.get(), 0, 0.2)) * (1 - unit(fly.get(), 0, 0.2)),
  }));

  const isNight = dark && phase !== 'leaving';
  const pill = isNight ? brand.noche : brand.papel;
  const ink = isNight ? brand.papel : brand.noche;
  const plate = { position: 'absolute', left: x, top: y, width: FRAME.w * s, height: FRAME.h * s } as const;
  const last = phase === 'end';
  const far = Math.max(width, height) * 1.25;

  return (
    <Animated.View
      ref={root}
      style={[StyleSheet.absoluteFill, styles.root, whole]}
      accessibilityViewIsModal
      {...(Platform.OS === 'web' ? ({ tabIndex: -1, role: 'dialog', 'aria-label': t.film.watch } as object) : null)}>
      {phase === 'leaving' ? null : <StatusBar style={dark ? 'light' : 'dark'} />}
      <Animated.View style={[StyleSheet.absoluteFill, styles.paper, paper]} />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[styles.night, { width: cover * 2, height: cover * 2, borderRadius: cover }, night]}
          aria-hidden
        />
        <Animated.View style={[StyleSheet.absoluteFill, backdrop]} aria-hidden>
          <Backdrop d={far} style={{ left: width * 0.5 - far * 0.32, top: height * 0.5 - far * 0.5 }} />
        </Animated.View>
        <FilmSymbol
          d={Math.max(SYMBOL.scene.r * 2 * s, target?.d ?? 0)}
          landing={target?.out ?? 0}
          {...{ pose, ring, bars, part, out, hidden, tone, fly }}
        />
        <Animated.View style={[plate, hello]}>
          <Greeting s={s} name={name} clock={clock} still={!moving} />
        </Animated.View>
        {phase === 'scenes' ? (
          <View style={plate} accessibilityLiveRegion="polite">
            <Scene key={scene} s={s} index={scene} still={!moving} />
          </View>
        ) : null}
        {phase === 'end' || phase === 'leaving' ? (
          <View style={plate}>
            <EndCard s={s} end={end} fly={fly} />
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.bar,
          {
            top: Math.max(insets.top, space.md) + space.xs,
            left: insets.left + space.xl,
            right: insets.right + space.lg,
          },
        ]}>
        {moving ? <Progress value={progress} ink={ink} fly={fly} /> : <View style={styles.flex} />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={replay ? t.film.close : t.film.skipLabel}
          onPress={() => leave('skipped')}
          disabled={phase === 'leaving'}
          hitSlop={space.sm}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={({ pressed }) => [
            styles.skip,
            {
              backgroundColor: pill,
              borderColor: focused ? ink : pill,
              opacity: phase === 'leaving' ? 0 : pressed ? 0.6 : 1,
            },
          ]}>
          <RNText style={[styles.skipText, { color: ink }]} maxFontSizeMultiplier={1.5}>
            {replay ? t.film.close : t.film.skip}
          </RNText>
        </Pressable>
      </View>

      {!moving && phase !== 'leaving' ? (
        <View style={[styles.dock, { bottom: Math.max(insets.bottom, space.lg) + space.sm }]}>
          <Button
            label={last ? (replay ? t.film.close : t.film.start) : t.film.next}
            tint={{ bg: ink, fg: pill }}
            onPress={() => {
              if (last) leave('completed');
              else if (phase === 'greeting') intoNight();
              else if (scene === SCENES - 1) beginEnd();
              else toScene(scene + 1);
            }}
          />
        </View>
      ) : null}
    </Animated.View>
  );
}

/** «Hola, {nombre}.» Un nombre largo encoge. */
function Greeting({ s, name, clock, still }: { s: number; name: string; clock: SharedValue<number>; still: boolean }) {
  const [full, setFull] = useState(0);
  const size = nameSize(full / s);
  const enter = (now: number, at: number) => {
    'worklet';
    const p = out3(unit(now, at, at + 300));
    return { opacity: unit(now, at, at + 140), transform: [{ translateY: (1 - p) * 80 * s }] };
  };
  const hello = useAnimatedStyle(() => enter(clock.get(), 1000));
  const who = useAnimatedStyle(() => enter(clock.get(), 1220));
  const cursor = useAnimatedStyle(() => {
    const c = clock.get();
    const on = still || c < 2500 || Math.floor((c - 2500) / 530) % 2 === 1;
    return { opacity: c > 1330 && on ? 1 : 0 };
  });
  const first = 800;
  const base = 960 - (NAME.size - size) * 0.3;
  const second = name ? `${name}.` : '';
  const wide = full ? Math.min(NAME.max, (full / s) * (size / NAME.size)) : 0;
  const bar = name ? { left: 84 + wide + 16, base } : { left: 84 + 392, base: first };
  const tall = (name ? size : NAME.size) * 0.83;
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, hello]}>
        <Line s={s} x={76} y={first} size={NAME.size} color={brand.noche}>
          {name ? `${t.film.hello},` : `${t.film.hello}.`}
        </Line>
      </Animated.View>
      {name ? (
        <Animated.View style={[StyleSheet.absoluteFill, who]}>
          <Line s={s} x={76} y={base} size={size} color={brand.noche} style={{ maxWidth: (NAME.max + 40) * s }}>
            {second}
          </Line>
        </Animated.View>
      ) : null}
      {/* Mide el nombre a tamaño completo, fuera de la vista. */}
      <View style={styles.measure} aria-hidden importantForAccessibility="no-hide-descendants">
        <RNText
          allowFontScaling={false}
          numberOfLines={1}
          onLayout={(e) => setFull(e.nativeEvent.layout.width)}
          style={{ fontFamily: fonts.bold, fontSize: NAME.size * s, letterSpacing: -0.05 * NAME.size * s }}>
          {second}
        </RNText>
      </View>
      <Animated.View
        style={[
          styles.cursor,
          {
            left: bar.left * s,
            top: (bar.base - tall * 0.86) * s,
            width: 18 * s,
            height: tall * s,
            borderRadius: 9 * s,
          },
          cursor,
        ]}
      />
    </>
  );
}

/** Una idea: rótulo grande arriba; las barras la cuentan debajo. */
function Scene({ s, index, still }: { s: number; index: number; still: boolean }) {
  const { lines, strong } = t.film.scenes[index];
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    // La primera espera a que la noche haya llenado la pantalla.
    if (!still) p.set(withDelay(index ? 0 : 340, withTiming(1, { duration: 520, easing: Easing.linear })));
  }, [index, p, still]);
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={lines.join(' ')} style={StyleSheet.absoluteFill}>
      {lines.map((text, i) => (
        <SceneLine key={text} p={p} order={i} s={s}>
          <Line s={s} x={76} y={264 + i * 84} size={82} color={strong.some((n) => n === i) ? brand.cielo : brand.papel}>
            {text}
          </Line>
        </SceneLine>
      ))}
    </View>
  );
}

function SceneLine({
  p,
  order,
  s,
  children,
}: React.PropsWithChildren<{ p: SharedValue<number>; order: number; s: number }>) {
  const style = useAnimatedStyle(() => {
    const q = out3(unit(p.get(), order * 0.16, order * 0.16 + 0.5));
    return { opacity: q, transform: [{ translateY: (1 - q) * 70 * s }] };
  });
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

/** Cierre: el nombre sale de detrás del símbolo, como en el logo horizontal, y el lema se posa debajo. */
function EndCard({ s, end, fly }: { s: number; end: SharedValue<number>; fly: SharedValue<number> }) {
  const h = SYMBOL.logo.r * 2;
  const w = (h * 155) / 42;
  const left = SYMBOL.logo.x - SYMBOL.logo.r + (h * 54) / 42;
  const reveal = (now: number, from: number, ms: number) => {
    'worklet';
    return out3(unit(now, from, from + ms));
  };
  const gone = useAnimatedStyle(() => ({ opacity: 1 - unit(fly.get(), 0, 0.12) }));
  const windowed = useAnimatedStyle(() => ({ transform: [{ translateX: (reveal(end.get(), 560, 420) - 1) * w * s }] }));
  const inner = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - reveal(end.get(), 560, 420)) * w * s }] }));
  const one = useAnimatedStyle(() => ({
    opacity: reveal(end.get(), 820, 260),
    transform: [{ translateY: (1 - reveal(end.get(), 820, 260)) * 18 * s }],
  }));
  const two = useAnimatedStyle(() => ({
    opacity: reveal(end.get(), 940, 260),
    transform: [{ translateY: (1 - reveal(end.get(), 940, 260)) * 18 * s }],
  }));
  const x = SYMBOL.logo.x - SYMBOL.logo.r;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, gone]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`easycounts. ${t.film.slogan.join(' ')}`}>
      <Animated.View
        style={[
          styles.window,
          { left: left * s, width: w * s, top: (SYMBOL.logo.y - SYMBOL.logo.r) * s, height: h * s },
          windowed,
        ]}>
        <Animated.View style={inner}>
          <Svg width={w * s} height={h * s} viewBox="57 9 155 42">
            <Path d={WORDMARK} fill={brand.tinta} />
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, one]}>
        <Line s={s} x={x} y={744} size={48} weight="semibold" track={-0.02} color={brand.noche}>
          {t.film.slogan[0]}
        </Line>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, two]}>
        <Line s={s} x={x} y={800} size={48} weight="semibold" track={-0.02} color={brand.azul}>
          {t.film.slogan[1]}
        </Line>
      </Animated.View>
    </Animated.View>
  );
}

function Progress({ value, ink, fly }: { value: SharedValue<number>; ink: string; fly: SharedValue<number> }) {
  const [w, setW] = useState(0);
  const fill = useAnimatedStyle(() => ({ transform: [{ translateX: (value.get() - 1) * w }] }));
  const seen = useAnimatedStyle(() => ({ opacity: 1 - unit(fly.get(), 0, 0.2) }));
  return (
    <Animated.View style={[styles.track, seen]} onLayout={(e) => setW(e.nativeEvent.layout.width)} aria-hidden>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: ink, opacity: 0.2 }]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.fill, { backgroundColor: ink }, fill]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden', zIndex: 10 },
  paper: { backgroundColor: brand.papel },
  night: { position: 'absolute', left: 0, top: 0, backgroundColor: brand.noche },
  flex: { flex: 1 },
  window: { position: 'absolute', overflow: 'hidden' },
  measure: { position: 'absolute', left: 0, top: 0, width: 9999, opacity: 0, alignItems: 'flex-start' },
  cursor: { position: 'absolute', backgroundColor: brand.azul },
  bar: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: space.lg },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { borderRadius: 2 },
  skip: {
    minHeight: touchTarget,
    minWidth: 72,
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 2,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  skipText: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  dock: { position: 'absolute', left: space.xl, right: space.xl, maxWidth: 420, marginHorizontal: 'auto' },
});
