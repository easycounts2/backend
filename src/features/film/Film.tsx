import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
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
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { Button } from '@/components/ui';
import { lang, t } from '@/i18n';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { curves, film, fonts, motion, space, touchTarget, useTheme } from '@/theme';

import { Blueprint, Orbits, Paper } from './Blueprint';
import { filmBridge } from './bridge';
import { FilmVideo, type FilmVideoHandle } from './FilmVideo';
import { Line } from './Line';
import type { FilmOutcome } from './store';
import { type FilmSource, loadFilm, releaseFilm } from './source';
import {
  BLEED,
  CIRCLE,
  coverRadius,
  FRAME,
  IDEAS_AT,
  NAME,
  nameSize,
  SCENES,
  skipSecond,
  stage,
  TIME,
} from './timeline';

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

/** greeting → footage | scenes → end → leaving. Se puede pasar a `leaving` desde cualquiera. */
type Phase = 'greeting' | 'footage' | 'scenes' | 'end' | 'leaving';

interface Props {
  /** Nombre ya preparado para saludar; vacío si no lo sabemos. */
  name: string;
  replay?: boolean;
  /**
   * Círculo de la pantalla que espera debajo: el de la película vuela hasta él. `d` es su diámetro y
   * `gap` su abertura en reposo, en proporción al diámetro.
   */
  target?: { ref: { current: HostInstance | null }; d: number; gap: number };
  onDone: (outcome: FilmOutcome) => void;
}

export function Film({ name, replay = false, target, onDone }: Props) {
  const moving = useMotionAllowed();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { s, x, y, framed } = stage(width, height);
  const cover = coverRadius(width, height, s) / CIRCLE.greeting.r;

  const [phase, setPhase] = useState<Phase>('greeting');
  const [scene, setScene] = useState(0);
  const [source, setSource] = useState<FilmSource | null>(null);
  const [failed, setFailed] = useState(!moving || lang !== 'es');
  const [ready, setReady] = useState(false);
  const [greeted, setGreeted] = useState(false);
  const [dark, setDark] = useState(false);
  const [focused, setFocused] = useState(false);
  const native = failed;

  const root = useRef<HostInstance>(null);
  const video = useRef<FilmVideoHandle>(null);
  const born = useRef(0);
  const phaseRef = useRef<Phase>('greeting');
  const modeRef = useRef<'footage' | 'native'>(failed ? 'native' : 'footage');
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  // Relojes: todo el dibujo sale de estos números, en el hilo de interfaz.
  const clock = useSharedValue(moving ? 0 : TIME.greeting);
  const zoom = useSharedValue(0);
  const tone = useSharedValue(0); // 0 crema, 1 verde
  const footage = useSharedValue(0);
  const alba = useSharedValue(1);
  const inScenes = useSharedValue(0);
  const apart = useSharedValue(0);
  const hidden = useSharedValue(0);
  const end = useSharedValue(0);
  const ending = useSharedValue(0);
  /** El círculo, ya invisible tras el corte, espera donde el metraje deja el suyo. */
  const parked = useSharedValue(0);
  const fly = useSharedValue(0);
  const veil = useSharedValue(1);
  const progress = useSharedValue(0);
  const goal = useSharedValue({ x: 0, y: 0, r: 0, gap: 0 });

  const go = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const total = TIME.greeting + TIME.zoom + TIME.footage + TIME.end;

  // ── Arranque ──────────────────────────────────────────────────────────────
  useEffect(() => {
    born.current = Date.now();
    track('intro_started', { film: modeRef.current, replay });
    // Si el círculo viene volando desde el registro, se espera a que llegue y no se vuelve a dibujar.
    const wait = moving ? filmBridge.handoff() : null;
    const from = wait === null ? 0 : TIME.drawn;
    const hold = wait ?? 0;
    clock.set(moving ? from : TIME.greeting);
    if (moving) clock.set(withDelay(hold, withTiming(60000, linear(60000 - from))));
    const lead = hold + TIME.greeting - from;
    progress.set(withTiming((TIME.greeting + TIME.zoom) / total, linear(lead + TIME.zoom)));
    const id = setTimeout(() => setGreeted(true), lead);
    const relay = setTimeout(filmBridge.clear, hold + 60);
    let alive = true;
    if (modeRef.current === 'footage')
      loadFilm().then(
        (src) => alive && setSource(src),
        () => alive && setFailed(true),
      );
    return () => {
      alive = false;
      clearTimeout(id);
      clearTimeout(relay);
      filmBridge.clear();
      releaseFilm();
    };
    // Solo al montar: la película no se reinicia por un cambio de tamaño o de tema.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Cierre ────────────────────────────────────────────────────────────────
  const leave = useCallback(
    (how: 'completed' | 'skipped') => {
      if (phaseRef.current === 'leaving') return;
      const before = phaseRef.current;
      go('leaving');
      const film_ = modeRef.current;
      if (how === 'completed') track('intro_completed', { film: film_, replay });
      else track('intro_skipped', { film: film_, replay, second: skipSecond(Date.now() - born.current) });
      video.current?.pause();
      cancelAnimation(clock);
      cancelAnimation(zoom);
      cancelAnimation(end);
      const finish = (ms: number) => setTimeout(() => doneRef.current(how), ms);
      const plain = () => {
        veil.set(withTiming(0, { duration: moving ? motion.base : motion.reduced }));
        finish(moving ? motion.base : motion.reduced);
      };
      if (!moving || !target?.ref.current || !root.current) return plain();
      // A mitad de metraje el círculo nativo no está: aparece en su sitio y sale volando.
      if (before === 'footage') {
        parked.set(1);
        alba.set(withTiming(1, { duration: motion.fast }));
      }
      root.current.measureInWindow((ox, oy) => {
        if (!target.ref.current) return plain();
        target.ref.current.measureInWindow((tx, ty, w, h) => {
          if (!w || !h) return plain();
          const { d, gap } = target;
          // Centro del corte: medio disco más media abertura.
          goal.set({ x: tx - ox + w / 2, y: ty - oy + (d * (1 + gap)) / 2, r: d / 2, gap });
          footage.set(withTiming(0, { duration: motion.base }));
          inScenes.set(withTiming(0, { duration: motion.fast }));
          hidden.set(withTiming(0, { duration: motion.fast }));
          apart.set(withTiming(0, { duration: motion.base }));
          tone.set(withTiming(0, { duration: motion.base }));
          fly.set(withTiming(1, { duration: TIME.fly, easing: bez(curves.velo) }));
          finish(TIME.fly + 40);
        });
      });
    },
    [
      alba,
      apart,
      clock,
      end,
      fly,
      footage,
      go,
      goal,
      hidden,
      inScenes,
      moving,
      parked,
      replay,
      target,
      tone,
      veil,
      zoom,
    ],
  );

  const beginEnd = useCallback(() => {
    if (phaseRef.current === 'end' || phaseRef.current === 'leaving') return;
    go('end');
    setDark(false);
    alba.set(1);
    ending.set(1);
    hidden.set(withTiming(0, { duration: motion.fast }));
    apart.set(withTiming(0, { duration: motion.fast }));
    const ms = moving ? 180 : 0;
    tone.set(withTiming(0, { duration: ms }));
    footage.set(withTiming(0, { duration: ms }));
    inScenes.set(withTiming(0, { duration: ms }));
    end.set(moving ? withTiming(TIME.end, linear(TIME.end)) : TIME.end);
    progress.set(withTiming(1, linear(moving ? TIME.end : 0)));
  }, [alba, apart, end, ending, footage, go, hidden, inScenes, moving, progress, tone]);

  useEffect(() => {
    if (phase !== 'end' || !moving) return;
    const id = setTimeout(() => leave('completed'), TIME.end);
    return () => clearTimeout(id);
  }, [phase, moving, leave]);

  // ── Del saludo a lo siguiente ─────────────────────────────────────────────
  useEffect(() => {
    if (phase !== 'greeting' || !greeted) return;
    if (native) {
      if (!moving) return; // con movimiento reducido manda la persona
      modeRef.current = 'native';
    } else if (!ready) {
      const id = setTimeout(() => setFailed(true), TIME.patience);
      return () => clearTimeout(id);
    }
    zoom.set(withTiming(1, { duration: TIME.zoom, easing: Easing.in(Easing.quad) }));
    const id = setTimeout(() => {
      setDark(true);
      tone.set(1);
      if (native) {
        inScenes.set(withTiming(1, { duration: motion.slow, easing: bez(curves.reparto) }));
        go('scenes');
      } else {
        footage.set(1);
        alba.set(withTiming(0, { duration: 170 }));
        parked.set(withDelay(200, withTiming(1, { duration: 0 })));
        video.current?.play();
        progress.set(withTiming(1 - TIME.end / total, linear(TIME.footage)));
        go('footage');
      }
    }, TIME.zoom);
    return () => clearTimeout(id);
  }, [alba, footage, go, greeted, inScenes, moving, native, parked, phase, progress, ready, tone, total, zoom]);

  const toScenes = useCallback(
    (i: number) => {
      setDark(true);
      setScene(i);
      const ms = moving ? motion.slow : 0;
      tone.set(withTiming(1, { duration: moving ? motion.base : 0 }));
      footage.set(withTiming(0, { duration: motion.fast }));
      zoom.set(1);
      alba.set(1);
      inScenes.set(withTiming(1, { duration: ms }));
      hidden.set(withTiming(i === 1 ? 1 : 0, { duration: ms }));
      apart.set(withTiming(i === 2 ? 1 : 0, { duration: ms, easing: bez(curves.encaje) }));
      if (i === 3 && moving) haptic('aldia');
      go('scenes');
    },
    [alba, apart, footage, go, hidden, inScenes, moving, tone, zoom],
  );

  // Versión nativa: avanza sola, salvo con movimiento reducido.
  useEffect(() => {
    if (phase !== 'scenes' || !moving) return;
    progress.set(withTiming((scene + 2) / (SCENES + 2), linear(TIME.scene)));
    const id = setTimeout(() => (scene === SCENES - 1 ? beginEnd() : toScenes(scene + 1)), TIME.scene);
    return () => clearTimeout(id);
  }, [phase, scene, moving, beginEnd, toScenes, progress]);

  // Vigilancia: si el navegador no deja reproducir solo, versión nativa; si se para a mitad, al cierre.
  const broken = useCallback(() => {
    if (phaseRef.current === 'greeting') setFailed(true);
    else if (phaseRef.current === 'footage') {
      if ((video.current?.time() ?? 0) < 1) {
        modeRef.current = 'native';
        setFailed(true);
        toScenes(0);
      } else beginEnd();
    }
  }, [beginEnd, toScenes]);

  useEffect(() => {
    if (phase !== 'footage') return;
    let last = -1;
    const id = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const now = video.current?.time() ?? 0;
      if (now <= last + 0.01 || (last < 0 && now < 0.05)) broken();
      last = now;
    }, 1500);
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') {
        video.current?.pause();
        cancelAnimation(progress);
      } else {
        const at = (video.current?.time() ?? 0) * 1000;
        last = -1 + at / 1000;
        video.current?.play();
        progress.set(withTiming(1 - TIME.end / total, linear(Math.max(0, TIME.footage - at))));
      }
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [phase, broken, progress, total]);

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

  // Web: la barra del navegador acompaña al color de la escena.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const meta = document.querySelector('meta[name="theme-color"]');
    const old = meta?.getAttribute('content');
    meta?.setAttribute('content', dark ? film.green : film.cream);
    return () => {
      if (old) meta?.setAttribute('content', old);
    };
  }, [dark]);

  useEffect(() => {
    if (Platform.OS !== 'web' && !native) AccessibilityInfo.announceForAccessibility(t.film.description);
  }, [native]);

  // (Cada estilo lee sus relojes directamente: en web, Reanimated solo se suscribe a lo que ve ahí.)
  // ── Dibujo ────────────────────────────────────────────────────────────────
  /** El círculo es uno solo de principio a fin. Aquí, dónde está, en puntos de pantalla. */
  const pose = useDerivedValue(() => {
    const settle = out3(unit(clock.get(), 917, 1417));
    let ux: number = CIRCLE.drawn.x;
    let uy = mix(CIRCLE.drawn.y, CIRCLE.greeting.y, settle);
    let ur = mix(CIRCLE.drawn.r, CIRCLE.greeting.r, settle);
    const z = zoom.get();
    ur *= Math.exp(z * Math.log(cover));
    uy += z * 70;
    if (parked.get() || inScenes.get() > 0 || ending.get()) {
      const p = inScenes.get() > 0 && !ending.get() ? inScenes.get() : 1;
      ux = mix(ux, CIRCLE.allSquare.x, p);
      uy = mix(uy, CIRCLE.allSquare.y, p);
      ur = mix(ur, CIRCLE.allSquare.r, p);
    }
    if (ending.get()) {
      const e = unit(end.get(), 60, 520);
      const q = e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2;
      ux = mix(CIRCLE.allSquare.x, CIRCLE.logo.x, q);
      uy = mix(CIRCLE.allSquare.y, CIRCLE.logo.y, q);
      ur = mix(CIRCLE.allSquare.r, CIRCLE.logo.r, q);
    }
    const f = fly.get();
    const g = goal.get();
    return {
      x: mix(x + ux * s, g.x, f),
      y: mix(y + uy * s, g.y, f) - Math.sin(Math.PI * f) * 24,
      r: mix(ur * s, g.r, f),
    };
  });

  const paint = useAnimatedStyle(() => ({
    opacity: 1 - unit(fly.get(), 0.35, 0.95),
    backgroundColor: interpolateColor(tone.get(), [0, 1], [film.cream, film.green]),
  }));
  const paperLight = useAnimatedStyle(() => ({ opacity: 0.09 * (1 - tone.get()) * (1 - unit(end.get(), 0, 400)) }));
  const paperDark = useAnimatedStyle(() => ({ opacity: 0.13 * tone.get() }));
  const whole = useAnimatedStyle(() => ({ opacity: veil.get() }));
  const footageStyle = useAnimatedStyle(() => ({ opacity: footage.get() }));
  const orbits = useAnimatedStyle(() => {
    const p = inScenes.get();
    return { opacity: p, transform: [{ scale: 1.5 - 0.5 * p }, { rotate: `${(1 - p) * 40}deg` }] };
  });
  const plan = useAnimatedStyle(() => {
    const settle = out3(unit(clock.get(), 917, 1417));
    const k = mix(1, CIRCLE.greeting.r / CIRCLE.drawn.r, settle) * Math.exp(zoom.get() * Math.log(cover));
    const cy = mix(CIRCLE.drawn.y, CIRCLE.greeting.y, settle) + zoom.get() * 70;
    return {
      opacity: (1 - unit(zoom.get(), 0.5, 1)) * (1 - unit(fly.get(), 0, 0.25)) * (1 - tone.get()) * (1 - ending.get()),
      transform: [{ translateY: (cy - FRAME.h / 2) * s }, { scale: k }],
    };
  });
  const words = useAnimatedStyle(() => {
    const k = Math.exp(zoom.get() * Math.log(cover));
    const cy = CIRCLE.greeting.y + zoom.get() * 70;
    return {
      opacity: (1 - unit(fly.get(), 0, 0.2)) * (1 - unit(zoom.get(), 0.75, 1)) * (1 - ending.get()),
      transform: [{ translateY: (cy + (FRAME.h / 2 - CIRCLE.greeting.y) * k - FRAME.h / 2) * s }, { scale: k }],
    };
  });

  const pill = dark && phase !== 'leaving' ? film.green : film.cream;
  const ink = dark && phase !== 'leaving' ? film.cream : film.green;
  const plate = { position: 'absolute', left: x, top: y, width: FRAME.w * s, height: FRAME.h * s } as const;
  const last = phase === 'end';
  const status = phase === 'leaving' ? undefined : dark ? 'light' : 'dark';

  return (
    <Animated.View
      ref={root}
      style={[StyleSheet.absoluteFill, styles.root, whole]}
      accessibilityViewIsModal
      {...(Platform.OS === 'web' ? ({ tabIndex: -1, role: 'dialog', 'aria-label': t.film.watch } as object) : null)}>
      {status ? <StatusBar style={status} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, paint]}>
        <Animated.View style={[StyleSheet.absoluteFill, paperLight]}>
          <Paper s={s} x={x} y={y} color={film.green} />
        </Animated.View>
        {framed ? (
          <Animated.View style={[StyleSheet.absoluteFill, paperDark]}>
            <Paper s={s} x={x} y={y} color={film.cream} />
          </Animated.View>
        ) : null}
      </Animated.View>

      {framed && phase === 'footage' ? <Margin s={s} plate={plate} width={width} /> : null}

      {source !== null && !native ? (
        <Animated.View
          style={[
            plate,
            framed ? styles.clip : { top: y - BLEED * s, height: (FRAME.h + 2 * BLEED) * s },
            footageStyle,
          ]}>
          <FilmVideo
            ref={video}
            source={source}
            onReady={() => setReady(true)}
            onEnd={beginEnd}
            onFail={broken}
            style={{
              position: 'absolute',
              left: 0,
              top: framed ? -BLEED * s : 0,
              width: FRAME.w * s,
              height: (FRAME.h + 2 * BLEED) * s,
            }}
          />
        </Animated.View>
      ) : null}

      <View
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        accessible={!native}
        accessibilityRole={native ? undefined : 'image'}
        accessibilityLabel={native ? undefined : t.film.description}>
        <Animated.View style={[plate, plan]}>
          <Blueprint s={s} clock={clock} />
        </Animated.View>
        {native ? (
          <Animated.View style={[plate, orbits]}>
            <Orbits s={s} />
          </Animated.View>
        ) : null}
        <Disc
          pose={pose}
          base={CIRCLE.drawn.r * s}
          clock={clock}
          alba={alba}
          inScenes={inScenes}
          apart={apart}
          hidden={hidden}
          fly={fly}
          landing={{ color: colors.symbolTop, gap: target?.gap ?? 0 }}
        />
        <Animated.View style={[plate, words]}>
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
              else if (phase === 'greeting') toScenes(0);
              else if (scene === SCENES - 1) beginEnd();
              else toScenes(scene + 1);
            }}
          />
        </View>
      ) : null}
    </Animated.View>
  );
}

/** El logo como objeto: dos mitades que solo se mueven con transform y opacity. */
function Disc({
  pose,
  base,
  clock,
  alba,
  inScenes,
  apart,
  hidden,
  fly,
  landing,
}: {
  pose: SharedValue<{ x: number; y: number; r: number }>;
  base: number;
  landing: { color: string; gap: number };
} & Record<'clock' | 'alba' | 'inScenes' | 'apart' | 'hidden' | 'fly', SharedValue<number>>) {
  const d = base * 2;
  const place = useAnimatedStyle(() => {
    const p = pose.get();
    return {
      transform: [
        { translateX: p.x - base },
        { translateY: p.y - base },
        // En la película el logo va de pie; en la app, tumbado. Gira mientras vuela.
        { rotate: `${fly.get() * 90}deg` },
        { scale: p.r / base },
      ],
    };
  });
  const gap = (f: number, a: number) => {
    'worklet';
    return base * (landing.gap * f + 0.22 * a);
  };
  const left = useAnimatedStyle(() => ({
    opacity: unit(clock.get(), 330, 480) * alba.get() * mix(1, 0.16, hidden.get()),
    // Sobre verde, la mitad oscura pasa a crema: la versión invertida del logo.
    backgroundColor:
      fly.get() > 0
        ? interpolateColor(fly.get(), [0, 1], [film.green, landing.color])
        : interpolateColor(inScenes.get(), [0, 1], [film.green, film.cream]),
    transform: [{ translateX: -gap(fly.get(), apart.get()) }],
  }));
  const right = useAnimatedStyle(() => ({
    opacity: unit(clock.get(), 450, 600) * alba.get(),
    transform: [{ translateX: gap(fly.get(), apart.get()) }],
  }));
  return (
    <Animated.View style={[styles.disc, { width: d, height: d }, place]}>
      <Animated.View
        style={[{ width: base, height: d, borderTopLeftRadius: base, borderBottomLeftRadius: base }, left]}
      />
      <Animated.View
        style={[
          {
            width: base,
            height: d,
            borderTopRightRadius: base,
            borderBottomRightRadius: base,
            backgroundColor: film.alba,
          },
          right,
        ]}
      />
    </Animated.View>
  );
}

/** «Hola, {nombre}.» con la misma escala, tinta y ritmo que el original. Un nombre largo encoge. */
function Greeting({ s, name, clock, still }: { s: number; name: string; clock: SharedValue<number>; still: boolean }) {
  const [full, setFull] = useState(0);
  const size = nameSize(full / s);
  const enter = (now: number, at: number) => {
    'worklet';
    const p = out3(unit(now, at, at + 260));
    return { opacity: unit(now, at, at + 120), transform: [{ translateY: (1 - p) * 90 * s }] };
  };
  const hello = useAnimatedStyle(() => enter(clock.get(), 1000));
  const who = useAnimatedStyle(() => enter(clock.get(), 1250));
  const cursor = useAnimatedStyle(() => {
    const c = clock.get();
    const on = still || c < 2500 || Math.floor((c - 2500) / 530) % 2 === 1;
    return { opacity: c > 1330 && on ? 1 : 0 };
  });
  const base = 988 - (NAME.size - size) * 0.3;
  const second = name ? `${name}.` : '';
  const width = full ? Math.min(NAME.max, (full / s) * (size / NAME.size)) : 0;
  const bar = name ? { left: 98 + width + 14, base } : { left: 98 + 414, base: 826 };
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, hello]}>
        <Line s={s} x={90} y={826} size={NAME.size} color={film.green}>
          {name ? `${t.film.hello},` : `${t.film.hello}.`}
        </Line>
      </Animated.View>
      {name ? (
        <Animated.View style={[StyleSheet.absoluteFill, who]}>
          <Line s={s} x={90} y={base} size={size} color={film.green} style={{ maxWidth: (NAME.max + 40) * s }}>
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
            top: (bar.base - (name ? size : NAME.size) * 0.71) * s,
            width: 15 * s,
            height: (name ? size : NAME.size) * 0.83 * s,
          },
          cursor,
        ]}
      />
    </>
  );
}

/** Una escena de la versión nativa: rótulo grande arriba; el círculo cuenta la idea debajo. */
function Scene({ s, index, still }: { s: number; index: number; still: boolean }) {
  const { lines, strong } = t.film.scenes[index];
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    // La primera espera a que el círculo, que viene de tapar la pantalla, deje sitio al texto.
    if (!still) p.set(withDelay(index ? 0 : 260, withTiming(1, { duration: 520, easing: Easing.linear })));
  }, [index, p, still]);
  const leading = 84;
  const first = 352 - (lines.length - 1) * leading;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={lines.join(' ')} style={StyleSheet.absoluteFill}>
      {lines.map((text, i) => (
        <SceneLine key={text} p={p} order={i} s={s}>
          <Line s={s} y={first + i * leading} size={86} color={strong.some((n) => n === i) ? film.alba : film.cream}>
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

/** Cierre: el nombre sale de detrás del círculo y el lema se posa debajo. */
function EndCard({ s, end, fly }: { s: number; end: SharedValue<number>; fly: SharedValue<number> }) {
  const w = 660 * s;
  const reveal = (now: number, from: number, ms: number) => {
    'worklet';
    return out3(unit(now, from, from + ms));
  };
  const gone = useAnimatedStyle(() => ({ opacity: 1 - unit(fly.get(), 0, 0.3) }));
  const windowed = useAnimatedStyle(() => ({ transform: [{ translateX: -(1 - reveal(end.get(), 300, 460)) * w }] }));
  const inner = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - reveal(end.get(), 300, 460)) * w }] }));
  const one = useAnimatedStyle(() => ({
    opacity: reveal(end.get(), 620, 260),
    transform: [{ translateY: (1 - reveal(end.get(), 620, 260)) * 18 * s }],
  }));
  const two = useAnimatedStyle(() => ({
    opacity: reveal(end.get(), 780, 260),
    transform: [{ translateY: (1 - reveal(end.get(), 780, 260)) * 18 * s }],
  }));
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, gone]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`easycounts. ${t.film.slogan.join(' ')}`}>
      <Animated.View style={[styles.window, { left: 40 * s, width: w, top: 540 * s, height: 180 * s }, windowed]}>
        <Animated.View style={[StyleSheet.absoluteFill, inner]}>
          <Line s={s} x={4} y={132} size={120} color={film.green}>
            easycounts
          </Line>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, one]}>
        <Line s={s} x={50} y={760} size={37} weight="semibold" track={-0.02} color={film.green}>
          {t.film.slogan[0]}
        </Line>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, two]}>
        <Line s={s} x={50} y={802} size={37} weight="semibold" track={-0.02} color={film.green}>
          {t.film.slogan[1]}
        </Line>
      </Animated.View>
    </Animated.View>
  );
}

function Progress({ value, ink, fly }: { value: SharedValue<number>; ink: string; fly: SharedValue<number> }) {
  const [w, setW] = useState(0);
  const fill = useAnimatedStyle(() => ({ transform: [{ translateX: (value.get() - 1) * w }] }));
  const fade = useAnimatedStyle(() => ({ opacity: 1 - unit(fly.get(), 0, 0.3) }));
  return (
    <Animated.View
      style={[styles.track, fade]}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      aria-hidden
      importantForAccessibility="no-hide-descendants">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: ink, opacity: 0.18 }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: film.alba }, fill]} />
    </Animated.View>
  );
}

/** Escritorio: el fotograma es una lámina con marcas de corte y, al margen, las tres ideas según llegan. */
function Margin({
  s,
  plate,
  width,
}: {
  s: number;
  plate: { left: number; top: number; width: number; height: number };
  width: number;
}) {
  const [on, setOn] = useState(-1);
  useEffect(() => {
    const ids = IDEAS_AT.map((sec, i) => setTimeout(() => setOn(i), sec * 1000));
    return () => ids.forEach(clearTimeout);
  }, []);
  const room = plate.left - space.xxxl * 2;
  const m = 14;
  const corners = [
    { left: -m * 2, top: 0, width: m, height: 1 },
    { left: 0, top: -m * 2, width: 1, height: m },
    { right: -m * 2, top: 0, width: m, height: 1 },
    { right: 0, top: -m * 2, width: 1, height: m },
    { left: -m * 2, bottom: 0, width: m, height: 1 },
    { left: 0, bottom: -m * 2, width: 1, height: m },
    { right: -m * 2, bottom: 0, width: m, height: 1 },
    { right: 0, bottom: -m * 2, width: 1, height: m },
  ];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} aria-hidden>
      <View style={plate}>
        {corners.map((c, i) => (
          <View key={i} style={[styles.corner, c]} />
        ))}
      </View>
      {room > 220 && width > 1000 ? (
        <View style={[styles.ideas, { left: space.xxxl, width: room, top: plate.top, height: plate.height }]}>
          {t.film.scenes.slice(1).map((sc, i) => (
            <RNText key={i} style={[styles.idea, { opacity: i === on ? 1 : 0.5, fontSize: Math.min(28, 44 * s + 6) }]}>
              {sc.lines.join(' ')}
            </RNText>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden', zIndex: 10 },
  flex: { flex: 1 },
  clip: { overflow: 'hidden' },
  window: { position: 'absolute', overflow: 'hidden' },
  disc: { position: 'absolute', left: 0, top: 0, flexDirection: 'row' },
  measure: { position: 'absolute', left: 0, top: 0, width: 9999, opacity: 0, alignItems: 'flex-start' },
  cursor: { position: 'absolute', backgroundColor: film.alba },
  bar: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: space.lg },
  track: { flex: 1, height: 2, overflow: 'hidden' },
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
  corner: { position: 'absolute', backgroundColor: film.cream, opacity: 0.5 },
  ideas: { position: 'absolute', justifyContent: 'flex-end', gap: space.md },
  idea: { fontFamily: fonts.semibold, color: film.cream, letterSpacing: -0.6 },
});
