import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  type HostInstance,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/ui/Text';
import { listGroups } from '@/features/groups/api';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import type { EventProps } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { film, fonts, space } from '@/theme';

import { useEntrance } from './EntranceProvider';
import { FILM } from './film';
import { FilmCircle } from './FilmCircle';
import { type FilmHandle, FilmPlayer, filmReady, preloadFilm } from './FilmPlayer';
import { greetingName, nameLines } from './greeting';
import { Phrase, type PhraseLine, Rise } from './Rise';
import { entranceStore } from './store';
import {
  circleOpacity,
  clamp01,
  type Cue,
  CUES,
  FILM_AT,
  fitSize,
  KEPT,
  keptProgress,
  mixPose,
  MOVES,
  onPine,
  type Pose,
  poseAt,
  secondOf,
  stageFor,
  TOTAL,
} from './timeline';

/** Vuelo del círculo hasta «Crear mi primer grupo» y, encima, la aparición de la pantalla. */
const FLY = 720;
const REVEAL = 260;
/** Cuánto se espera a que la pantalla de llegada esté medida si se salta muy pronto. */
const LANDING_WAIT = 900;
/** Portada completa y quieta, justo antes de que el círculo se lance; y lo máximo que espera ahí. */
const HOLD_AT = 2000;
const HOLD_MAX = 6000;
const SLOGAN_HOLD = 320;
const NEVER = { reduceMotion: ReduceMotion.Never };
const fly = Easing.bezier(0.5, 0, 0.08, 1);

type Mode = NonNullable<EventProps<'film_started'>['mode']>;

interface Props {
  /** La navegación de debajo ya está montada y puede recibir la pantalla de llegada. */
  ready: boolean;
}

/** La entrada de easycounts: portada con tu nombre, la película (o su versión nativa) y un cierre
 * que se convierte en la pantalla siguiente. */
export function Entrance({ ready }: Props) {
  const { state, finish, landing } = useEntrance();
  const { session } = useAuth();
  const first = state === 'first';
  const still = !useMotionAllowed();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const stage = useMemo(
    () => stageFor(width, height, insets.top, insets.bottom),
    [width, height, insets.top, insets.bottom],
  );
  const { d, wide } = stage;

  const clock = useSharedValue(0);
  const words = useSharedValue(1);
  const exit = useSharedValue(0);
  const veil = useSharedValue(1);
  const from = useSharedValue<Pose>(stage.cover);
  const to = useSharedValue<Pose | null>(null);
  /** 0 = dibujo nativo; 1 = se ve la película. */
  const filming = useSharedValue(0);

  const player = useRef<FilmHandle>(null);
  const mode = useRef<Mode>(still ? 'still' : 'native');
  const leaving = useRef(false);
  const pushed = useRef(false);
  const [empty, setEmpty] = useState<boolean | null>(null);
  const withFilm = Boolean(FilmPlayer) && !still;

  /* --- Círculo ---------------------------------------------------------------------------------- */
  const pose = useDerivedValue<Pose>(() => {
    const target = to.get();
    if (target) return mixPose(from.get(), target, exit.get());
    return poseAt(clock.get(), stage, still);
  });
  const split = useDerivedValue(() => keptProgress(clock.get(), still) * (1 - exit.get()));
  const circle = useDerivedValue(() => (to.get() ? 1 : circleOpacity(clock.get(), still) * (1 - filming.get())));

  /* --- Reloj ------------------------------------------------------------------------------------ */
  const run = useCallback(() => {
    const now = clock.get();
    if (now >= TOTAL) return;
    clock.set(withTiming(TOTAL, { duration: TOTAL - now, easing: Easing.linear, ...NEVER }));
  }, [clock]);

  useEffect(() => {
    if (withFilm) preloadFilm(!first);
    run();
    // En segundo plano se detiene donde está: al volver sigue, no salta al final.
    const sub = AppState.addEventListener('change', (s) => {
      if (leaving.current) return;
      if (s === 'active') {
        if (mode.current === 'film') void player.current?.play();
        else run();
      } else {
        player.current?.pause();
        cancelAnimation(clock);
      }
    });
    return () => {
      sub.remove();
      cancelAnimation(clock);
    };
  }, [run, clock, withFilm, first]);

  /* --- Qué hay debajo --------------------------------------------------------------------------- */
  useEffect(() => {
    if (!first) return;
    let alive = true;
    listGroups()
      .then((g) => alive && setEmpty(g.length === 0))
      .catch(() => alive && setEmpty(true)); // sin respuesta: es una cuenta nueva
    return () => {
      alive = false;
    };
  }, [first]);

  const push = useCallback(() => {
    if (pushed.current) return;
    pushed.current = true;
    router.push('/primer-grupo');
  }, []);
  useEffect(() => {
    if (first && ready && empty) push();
  }, [first, ready, empty, push]);

  /* --- Salida ------------------------------------------------------------------------------------ */
  const reveal = useCallback(
    (after = 0) => {
      veil.set(
        withDelay(
          after,
          withTiming(0, { duration: REVEAL, ...NEVER }, (done) => {
            if (done) scheduleOnRN(finish);
          }),
          ReduceMotion.Never,
        ),
      );
    },
    [veil, finish],
  );

  const leave = useCallback(
    (how: 'completed' | 'skipped') => {
      if (leaving.current) return;
      leaving.current = true;
      const at = clock.get();
      cancelAnimation(clock);
      player.current?.pause();
      if (first) {
        const kind = mode.current;
        if (how === 'completed') track('film_completed', { mode: kind });
        else {
          const second = String(secondOf(at)) as NonNullable<EventProps<'film_skipped'>['second']>;
          track('film_skipped', { mode: kind, second });
        }
        if (session) void entranceStore.setOutcome(session.user.id, how);
      }
      words.set(withTiming(0, { duration: how === 'skipped' ? 140 : 220, ...NEVER }));
      if (!first || empty === false) return reveal();
      if (ready) push();
      const t0 = Date.now();
      const land = async () => {
        // Se mide al salir, no antes: si algo se ha recolocado mientras tanto, cuenta el sitio de ahora.
        const l = (await landing.current?.()) ?? null;
        if (!l && Date.now() - t0 < LANDING_WAIT) return void setTimeout(() => void land(), 32);
        if (!l || still) return reveal();
        // Si acaba la película, el círculo sale justo de donde estaba el suyo.
        from.set(to.get() ?? pose.get());
        to.set({ cx: l.cx, cy: l.cy, k: l.d / d, gap: l.gap, shift: 0, rot: 0 });
        filming.set(withTiming(0, { duration: 200, ...NEVER }));
        exit.set(withTiming(1, { duration: FLY, easing: fly, ...NEVER }));
        // La pantalla aparece mientras el círculo termina de asentarse: no hay un instante muerto.
        reveal(FLY * 0.8);
      };
      void land();
    },
    [clock, d, empty, exit, filming, first, from, landing, pose, push, ready, reveal, session, still, to, words],
  );
  const skip = useCallback(() => {
    haptic('paso');
    leave('skipped');
  }, [leave]);
  const end = useCallback(() => leave('completed'), [leave]);

  /* --- La película, si hay ------------------------------------------------------------------------ */
  /** Desde Ajustes no hubo registro durante el que descargarla: la portada, ya completa, espera un poco. */
  const hold = useCallback(async () => {
    if (first || !withFilm || leaving.current) return;
    const t0 = Date.now();
    if (filmReady()) return;
    cancelAnimation(clock);
    while (!filmReady() && !leaving.current && Date.now() - t0 < HOLD_MAX) await new Promise((r) => setTimeout(r, 80));
    if (!leaving.current) run();
  }, [first, withFilm, clock, run]);

  const handover = useCallback(async () => {
    if (!withFilm || leaving.current || mode.current === 'film') return;
    // Si no está lista, no se espera: la versión nativa sigue sin que se note.
    if (!(await player.current?.play()) || leaving.current) return;
    mode.current = 'film';
    cancelAnimation(clock);
    words.set(0);
    filming.set(withTiming(1, { duration: 120, ...NEVER }));
  }, [withFilm, clock, words, filming]);

  const onFilmTime = useCallback(
    (s: number) => {
      if (!leaving.current) clock.set(Math.min(TOTAL - 1, FILM_AT + s * 1000));
    },
    [clock],
  );
  const onFilmFail = useCallback(
    (s: number) => {
      if (leaving.current) return;
      mode.current = 'native';
      // Al principio se cuenta entera en nativo; si ya se había visto casi todo, solo el cierre.
      clock.set(s < 4 ? FILM_AT : MOVES.close[0]);
      filming.set(withTiming(0, { duration: 160, ...NEVER }));
      words.set(1);
      run();
    },
    [clock, filming, words, run],
  );
  const onFilmEnd = useCallback(() => {
    const box = filmBox(stage.width, stage.height, wide);
    // El círculo dibujado sustituye al del último fotograma, en su sitio exacto, y sale volando.
    const last: Pose = {
      cx: box.left + FILM.end.cx * box.width,
      cy: box.top + FILM.end.cy * box.height,
      k: (FILM.end.d * box.width) / d,
      gap: 0,
      shift: 0,
      rot: -90,
    };
    from.set(last);
    to.set(last);
    // Un respiro sobre el lema: en la película termina de escribirse en el último instante.
    setTimeout(end, SLOGAN_HOLD);
  }, [d, end, from, stage, to, wide]);

  useAnimatedReaction(
    () => clock.get(),
    (now, before) => {
      if (before === null || now === before) return;
      if (before < HOLD_AT && now >= HOLD_AT) scheduleOnRN(hold);
      if (before < FILM_AT && now >= FILM_AT) scheduleOnRN(handover);
      if (now >= TOTAL && before < TOTAL) scheduleOnRN(end);
    },
    [hold, handover, end],
  );

  /* --- Medición, teclado y botón atrás -------------------------------------------------------------- */
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !first) return;
    started.current = true;
    track('film_started', { mode: still ? 'still' : withFilm ? 'film' : 'native' });
  }, [first, still, withFilm]);

  const rootRef = useRef<HostInstance>(null);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') skip();
      };
      (rootRef.current as unknown as HTMLElement | null)?.focus({ preventScroll: true });
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      skip();
      return true;
    });
    return () => back.remove();
  }, [skip]);

  /* --- Estilos animados ----------------------------------------------------------------------------- */
  const root = useAnimatedStyle(() => ({ opacity: veil.get() }));
  const filmStyle = useAnimatedStyle(() => ({ opacity: filming.get() }));
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: clamp01(clock.get() / TOTAL) }] }));
  const light = useAnimatedStyle(() => ({ opacity: onPine(clock.get(), filming.get()) }));
  const dark = useAnimatedStyle(() => ({ opacity: 1 - onPine(clock.get(), filming.get()) }));
  const skipStyle = useAnimatedStyle(() => ({ opacity: Math.max(words.get(), filming.get()) * (1 - exit.get()) }));

  /* --- Composición ----------------------------------------------------------------------------------- */
  const e = t.entrance;
  const name = greetingName(session?.user.user_metadata?.display_name);
  const pad = wide ? Math.round(width * 0.08) : space.xl;
  const column = wide ? width * 0.42 : width - pad * 2;
  const full = width - pad * 2;
  const tall = Math.min(height * (wide ? 0.2 : 0.105), wide ? 168 : 92);
  const { petroleo, crema, melocoton } = film;

  const hello = name ? [e.hello, ...nameLines(name)] : [e.helloAlone];
  if (!hello[hello.length - 1].endsWith('…')) hello[hello.length - 1] += '.';
  const helloSize = fitSize(hello, column, tall);
  /** Líneas normales y, la última, tan grande como quepa. */
  const punch = (texts: readonly string[], room: number, max: number, small: string, big: string): PhraseLine[] => {
    const lead = texts.slice(0, -1);
    const size = fitSize(lead, room, max * 0.52);
    return [
      ...lead.map((text) => ({ text, size, color: small })),
      { text: texts[texts.length - 1], size: fitSize(texts.slice(-1), room, max), color: big },
    ];
  };
  const shoutMax = Math.min(height * (wide ? 0.34 : 0.22), wide ? 300 : 176);
  const missionSize = fitSize(
    [...e.mission.slice(2), e.mission[0]],
    full,
    Math.min(height * (wide ? 0.13 : 0.075), 112),
  );
  const mission: PhraseLine[] = e.mission.map((text, i) => ({
    text,
    size: i === 1 ? fitSize([text], full, missionSize * 1.45) : missionSize,
    color: i === 1 ? melocoton : crema,
  }));
  const fiftySize = Math.min((width / 2 - pad) / 1.3, height * 0.3);
  const ideas = [
    { idea: e.share, cue: CUES.share },
    { idea: e.approve, cue: CUES.approve },
    { idea: e.settle, cue: CUES.settle },
  ];
  const brandSize = fitSize(['easycounts.'], full, Math.min(height * 0.085, wide ? 96 : 64));
  const sloganSize = Math.max(20, brandSize * 0.42);
  const line = { clock, stage: words, still };
  const box = filmBox(width, height, wide);
  const faceSize = Math.round(d * 0.1);

  return (
    <Animated.View
      ref={rootRef}
      tabIndex={-1}
      style={[styles.root, noOutline, root]}
      accessibilityViewIsModal
      onAccessibilityEscape={skip}
      role="dialog"
      aria-modal
      aria-label={e.spoken(name)}>
      <StatusBar style="dark" hidden={Platform.OS !== 'web'} />
      <Grid width={width} height={height} wide={wide} clock={clock} stage={words} />

      <FilmCircle
        d={d}
        pose={pose}
        split={split}
        opacity={circle}
        landed={exit}
        behind={<Construction d={d} {...line} />}
        top={
          <>
            <Face d={d} part="top" size={faceSize} cue={CUES.share} {...line}>
              {e.share.top}
            </Face>
            <Face d={d} part="top" size={faceSize} cue={[13400, 14000]} {...line}>
              {e.settle.after}
            </Face>
          </>
        }
        bottom={
          <>
            <Face d={d} part="bottom" thin size={faceSize * 0.72} cue={[9700, 10650]} {...line}>
              {e.share.bottom}
            </Face>
            <Face d={d} part="bottom" size={faceSize} cue={[11000, 11800]} {...line}>
              {e.approve.before}
            </Face>
            <Face d={d} part="bottom" size={faceSize} cue={[11840, 12450]} {...line}>
              {e.approve.after}
            </Face>
            <Face d={d} part="bottom" size={faceSize * 0.9} cue={[12600, 13350]} {...line}>
              {e.settle.before}
            </Face>
          </>
        }
      />

      <View style={styles.fill} aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
        {/* Portada */}
        <Block stage={stage} pad={pad} column={column}>
          {hello.map((text, i) => (
            <Phrase
              key={text + i}
              {...line}
              cue={i ? CUES.name : CUES.hello}
              delay={i > 1 ? 90 : 0}
              caret={i === hello.length - 1 ? melocoton : undefined}
              lines={[{ text, size: helloSize, color: petroleo }]}
            />
          ))}
        </Block>

        {/* Manifiesto, sobre la mitad verde */}
        <View style={[styles.fill, styles.middle, { paddingHorizontal: pad }]}>
          <Phrase {...line} cue={CUES.not} lines={punch(e.not, full, shoutMax, crema, melocoton)} />
        </View>
        <View style={[styles.fill, styles.middle, { paddingHorizontal: pad }]}>
          <Phrase {...line} cue={CUES.mission} lines={mission} />
        </View>

        {/* 50 / 50: cada mitad del círculo llena media pantalla */}
        <View style={[styles.fill, styles.row]}>
          {[crema, petroleo].map((color, i) => (
            <View
              key={color}
              style={[styles.side, { paddingTop: i ? fiftySize * 0.7 : 0, paddingBottom: i ? 0 : fiftySize * 0.7 }]}>
              <Phrase
                {...line}
                center
                cue={CUES.fifty}
                delay={i * 110}
                lines={[{ text: '50', size: fiftySize, color }]}
              />
            </View>
          ))}
        </View>

        {/* Tres ideas: el círculo hace lo que dice la frase */}
        {ideas.map(({ idea, cue }) => (
          <Block key={cue[0]} stage={stage} pad={pad} column={column}>
            <Phrase {...line} cue={cue} lines={punch(idea.lines, column, tall, petroleo, petroleo)} />
          </Block>
        ))}

        {/* Cierre */}
        <View style={[styles.fill, styles.center, { top: stage.end.cy + (d * stage.end.k) / 2 + height * 0.05 }]}>
          <Phrase
            {...line}
            center
            cue={CUES.brand}
            lines={[{ text: 'easycounts.', size: brandSize, color: petroleo }]}
          />
          <View style={{ height: height * 0.02 }} />
          <Phrase
            {...line}
            center
            cue={CUES.slogan}
            lines={e.slogan.map((text) => ({ text, size: sloganSize, color: petroleo }))}
          />
        </View>
      </View>

      {withFilm && FilmPlayer ? (
        <Animated.View pointerEvents="none" style={[styles.fill, filmStyle]}>
          <FilmPlayer ref={player} box={box} onTime={onFilmTime} onEnd={onFilmEnd} onFail={onFilmFail} />
        </Animated.View>
      ) : null}

      <Animated.View
        style={[styles.skipWrap, { top: insets.top + space.sm, right: wide ? pad - space.lg : space.sm }, skipStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={e.skip}
          accessibilityHint={first ? e.skipHint : e.closeHint}
          hitSlop={space.sm}
          onPress={skip}
          style={({ pressed }) => [styles.skip, { opacity: pressed ? 0.5 : 1 }]}>
          <View>
            {(
              [
                [dark, film.petroleo],
                [light, film.crema],
              ] as const
            ).map(([style, color], i) => (
              <Animated.View key={color} style={[i ? styles.over : null, style]} aria-hidden>
                <Text variant="bodyStrong" maxFontSizeMultiplier={1.5} style={{ color }}>
                  {e.skip}
                </Text>
                <View style={[styles.track, { backgroundColor: color }]} />
                <Animated.View style={[styles.bar, { backgroundColor: color }, bar]} />
              </Animated.View>
            ))}
          </View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

/** Dónde va la película: entera, sobre el mismo crema. En escritorio, una columna centrada. */
function filmBox(width: number, height: number, wide: boolean) {
  const { aspect } = FILM;
  const h = Math.min(wide ? height * 0.9 : height, width / aspect);
  const w = h * aspect;
  return { left: (width - w) / 2, top: (height - h) / 2, width: w, height: h };
}

/** Bloque de texto de la portada y de las ideas: abajo a la izquierda en el móvil, centrado en alto en escritorio. */
function Block({
  stage,
  pad,
  column,
  children,
}: {
  stage: ReturnType<typeof stageFor>;
  pad: number;
  column: number;
  children: React.ReactNode;
}) {
  return (
    <View
      style={[
        styles.fill,
        stage.wide
          ? { justifyContent: 'center', paddingLeft: pad, width: pad + column }
          : { justifyContent: 'flex-end', paddingHorizontal: pad, paddingBottom: stage.bottom + stage.height * 0.09 },
      ]}>
      {children}
    </View>
  );
}

type Line = {
  clock: ReturnType<typeof useSharedValue<number>>;
  stage: ReturnType<typeof useSharedValue<number>>;
  still: boolean;
};

/** Lo que se lee dentro de una mitad. Va en el disco, así que se mueve con ella. */
function Face({
  d,
  part,
  size,
  cue,
  thin,
  children,
  ...line
}: Line & { d: number; part: 'top' | 'bottom'; size: number; cue: Cue; thin?: boolean; children: string }) {
  const h = Math.round(size * 1.2);
  const place = part === 'top' ? { top: d * 0.27 - h / 2 } : { bottom: d * (thin ? (1 - KEPT) * 0.62 : 0.25) - h / 2 };
  return (
    <View style={[styles.face, place]}>
      <Rise {...line} cue={cue} delay={120} height={h}>
        <Text
          maxFontSizeMultiplier={1}
          style={{
            fontFamily: fonts.semibold,
            fontSize: size,
            lineHeight: h,
            letterSpacing: size * -0.035,
            fontVariant: ['tabular-nums'],
            color: part === 'top' ? film.crema : film.petroleo,
          }}>
          {children}
        </Text>
      </Rise>
    </View>
  );
}

/** La retícula: se dibuja de arriba abajo y de izquierda a derecha, una vez. */
function Grid({
  width,
  height,
  wide,
  clock,
  stage,
}: { width: number; height: number; wide: boolean } & Omit<Line, 'still'>) {
  const step = width / (wide ? 12 : 6);
  const cols = Array.from({ length: wide ? 11 : 5 }, (_, i) => Math.round((i + 1) * step));
  const rows = Array.from({ length: Math.floor(height / step) }, (_, i) => Math.round((i + 1) * step));
  const down = useAnimatedStyle(() => ({
    opacity: stage.get(),
    transform: [{ scaleY: 1 - Math.pow(1 - clamp01(clock.get() / 900), 4) }],
  }));
  const across = useAnimatedStyle(() => ({
    opacity: stage.get(),
    transform: [{ scaleX: 1 - Math.pow(1 - clamp01((clock.get() - 120) / 900), 4) }],
  }));
  return (
    <View style={styles.fill} pointerEvents="none">
      <Animated.View style={[styles.fill, styles.fromTop, down]}>
        {cols.map((x) => (
          <View key={x} style={[styles.v, { left: x }]} />
        ))}
      </Animated.View>
      <Animated.View style={[styles.fill, styles.fromLeft, across]}>
        {rows.map((y) => (
          <View key={y} style={[styles.h, { top: y }]} />
        ))}
      </Animated.View>
    </View>
  );
}

function drawn(t: number, stage: number) {
  'worklet';
  return clamp01((t - 150) / 250) * (1 - clamp01((t - 2300) / 250)) * stage;
}

/** Líneas de construcción del símbolo: contorno, ejes y de quién es cada mitad. Solo en la portada. */
function Construction({ d, clock, stage, still }: Line & { d: number }) {
  const o = d * 0.11;

  const ring = useAnimatedStyle(() => ({
    opacity: drawn(clock.get(), stage.get()),
    transform: [{ scale: still ? 1 : 0.82 + 0.18 * (1 - Math.pow(1 - clamp01((clock.get() - 150) / 800), 4)) }],
  }));
  const axis = useAnimatedStyle(() => ({
    opacity: drawn(clock.get(), stage.get()),
    transform: [{ scaleX: still ? 1 : 1 - Math.pow(1 - clamp01((clock.get() - 250) / 800), 4) }],
  }));
  const pole = useAnimatedStyle(() => ({
    opacity: drawn(clock.get(), stage.get()),
    transform: [{ scaleY: still ? 1 : 1 - Math.pow(1 - clamp01((clock.get() - 350) / 800), 4) }],
  }));
  const long = d * 1.7;
  return (
    <>
      <Animated.View
        style={[styles.ring, { left: -o, top: -o, width: d + o * 2, height: d + o * 2, borderRadius: d }, ring]}
      />
      <Animated.View style={[styles.axis, { top: d / 2, left: -o * 1.9, width: d * 2 + o * 1.9 }, axis]} />
      <Animated.View style={[styles.pole, { left: d / 2, top: -d, height: d * 3 }, pole]} />
      {['45deg', '-45deg'].map((rotate) => (
        <View
          key={rotate}
          style={[styles.diagonal, { top: d / 2, left: (d - long) / 2, width: long, transform: [{ rotate }] }]}>
          <Animated.View style={[styles.stroke, axis]} />
        </View>
      ))}
      {/* Cota: mide el círculo entero, como en la película. */}
      <Animated.View style={[styles.ruler, { left: -o * 2.4, top: 0, height: d }, pole]}>
        <View style={styles.tick} />
        <View style={styles.tick} />
      </Animated.View>
    </>
  );
}

/** El diálogo recibe el foco al abrirse, sin marco: el primer tabulador lleva a «Saltar». */
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: film.crema, overflow: 'hidden', zIndex: 10 },
  fill: { ...StyleSheet.absoluteFill },
  middle: { justifyContent: 'center' },
  row: { flexDirection: 'row' },
  center: { alignItems: 'center' },
  side: { width: '50%', alignItems: 'center', justifyContent: 'center' },
  face: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  fromTop: { transformOrigin: 'top' },
  fromLeft: { transformOrigin: 'left' },
  v: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: film.linea },
  h: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: film.linea },
  ring: { position: 'absolute', borderWidth: 1, borderStyle: 'dashed', borderColor: film.petroleo },
  axis: { position: 'absolute', height: 1, backgroundColor: film.petroleo },
  pole: { position: 'absolute', width: 1, backgroundColor: film.petroleo },
  diagonal: { position: 'absolute', height: 1 },
  stroke: { height: 1, backgroundColor: film.petroleo, opacity: 0.4 },
  ruler: {
    position: 'absolute',
    width: 9,
    borderLeftWidth: 1,
    borderColor: film.petroleo,
    justifyContent: 'space-between',
  },
  tick: { height: 1, width: 9, marginLeft: -5, backgroundColor: film.petroleo },
  skipWrap: { position: 'absolute' },
  skip: { minHeight: 48, minWidth: 80, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center' },
  over: { ...StyleSheet.absoluteFill },
  track: { height: 1.5, borderRadius: 1, opacity: 0.22, marginTop: 1 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1.5, borderRadius: 1, transformOrigin: 'left' },
});
