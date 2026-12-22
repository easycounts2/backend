/**
 * Guion y tiempos de la entrada de easycounts. Un solo reloj (0 → TOTAL, en ms) mueve todo: el círculo,
 * los textos, la retícula y el progreso. Así se puede cortar en cualquier instante sin saltos.
 * Puro y sin dependencias de React para poder probarlo.
 */
/** La portada ya llena la pantalla con las dos mitades: aquí entra la película (o sigue el dibujo). */
export const FILM_AT = 2750;
export const TOTAL = 16300;
/** En la película ya recortada, cuándo el fondo pasa de verde a crema (fotograma 361 del original). */
const FILM_CREAM_AT = 12560;

export type Cue = readonly [number, number];

/** Tramos en los que el círculo viaja de una composición a la siguiente. */
export const MOVES = {
  /** La portada se acerca hasta que cada mitad llena media pantalla. */
  dive: [2100, 2750],
  /** Pasa a la mitad verde. */
  pine: [2750, 3300],
  /** Vuelve al corte: 50 / 50. */
  halves: [6950, 7550],
  /** Se aleja: vuelve a ser un círculo, ya con el corte horizontal de la app. */
  back: [8750, 9400],
  /** Al centro, para el cierre. */
  close: [13950, 14550],
} as const satisfies Record<string, Cue>;

/** Entrada y salida de cada texto. */
export const CUES = {
  hello: [450, 2200],
  name: [650, 2250],
  not: [3150, 4750],
  mission: [4850, 7050],
  fifty: [7400, 8850],
  share: [9300, 10850],
  approve: [10950, 12450],
  settle: [12550, 14000],
  brand: [14400, TOTAL + 400],
  slogan: [14700, TOTAL + 400],
} as const satisfies Record<string, Cue>;

/** «Comparte solo lo que elijas»: qué parte del círculo queda solo para ti. Es un dibujo, no un importe. */
export const KEPT = 0.7;

export function clamp01(x: number): number {
  'worklet';
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** Muelle con amortiguación crítica: sale rápido y se posa sin rebote. */
export function settleCurve(x: number): number {
  'worklet';
  const k = 7;
  const v = clamp01(x);
  return (1 - (1 + k * v) * Math.exp(-k * v)) / (1 - (1 + k) * Math.exp(-k));
}

/** Para los viajes largos del círculo: arranca con peso y se posa. */
export function travelCurve(x: number): number {
  'worklet';
  const v = clamp01(x);
  return v < 0.5 ? 8 * v * v * v * v : 1 - Math.pow(-2 * v + 2, 4) / 2;
}

/** Avance 0..1 de un tramo. Con «reducir movimiento» no hay viaje: cambia de golpe a mitad (con fundido). */
export function travel(t: number, move: Cue, still: boolean): number {
  'worklet';
  if (still) return t >= (move[0] + move[1]) / 2 ? 1 : 0;
  return travelCurve((t - move[0]) / (move[1] - move[0]));
}

export type Pose = {
  /** Centro del corte, en puntos de la pantalla. */
  cx: number;
  cy: number;
  /** Escala sobre el diámetro base. */
  k: number;
  /** Separación entre mitades, en diámetros. */
  gap: number;
  /** Desalineado, en diámetros. */
  shift: number;
  /** Giro en grados. -90: verde a la izquierda, como en la película. 0: verde arriba, como en la app. */
  rot: number;
};

export type Stage = {
  width: number;
  height: number;
  top: number;
  bottom: number;
  wide: boolean;
  /** Diámetro base del círculo. */
  d: number;
  home: Pose;
  cover: Pose;
  halves: Pose;
  pine: Pose;
  end: Pose;
};

const REST = 0.024;

/** Coloca las cuatro composiciones para cualquier pantalla. */
export function stageFor(width: number, height: number, top: number, bottom: number): Stage {
  const wide = width >= 960 || width > height * 1.1;
  const d = Math.round(wide ? Math.min(width * 0.34, height * 0.62) : Math.min(width * 0.74, height * 0.36));
  // Radio con el que una sola mitad tapa la pantalla entera, esquinas incluidas.
  const r = Math.hypot(width, height / 2) * 1.04;
  const big = (2 * r) / d;
  const free = height - top - bottom;
  const home: Pose = wide
    ? { cx: width * 0.71, cy: height / 2, k: 1, gap: REST, shift: 0, rot: 0 }
    : { cx: width / 2, cy: top + free * 0.33, k: 1, gap: REST, shift: 0, rot: 0 };
  return {
    width,
    height,
    top,
    bottom,
    wide,
    d,
    home,
    // La película parte de un círculo entero, sin línea entre las mitades.
    cover: { ...home, gap: 0, rot: -90 },
    halves: { cx: width / 2, cy: height / 2, k: big, gap: 0, shift: 0, rot: -90 },
    pine: { cx: width + 8, cy: height / 2, k: big, gap: 0, shift: 0, rot: -90 },
    end: { cx: width / 2, cy: top + free * 0.34, k: wide ? 0.7 : 0.78, gap: REST, shift: 0, rot: 0 },
  };
}

function lerp(a: number, b: number, p: number): number {
  'worklet';
  return a + (b - a) * p;
}

/** Mezcla dos composiciones. La escala va en proporción (logarítmica) para que el zoom sea constante. */
export function mixPose(a: Pose, b: Pose, p: number): Pose {
  'worklet';
  if (p <= 0) return a;
  if (p >= 1) return b;
  return {
    cx: lerp(a.cx, b.cx, p),
    cy: lerp(a.cy, b.cy, p),
    k: Math.exp(lerp(Math.log(a.k), Math.log(b.k), p)),
    gap: lerp(a.gap, b.gap, p),
    shift: lerp(a.shift, b.shift, p),
    rot: lerp(a.rot, b.rot, p),
  };
}

function ramp(t: number, a: number, b: number, still: boolean): number {
  'worklet';
  if (still) return t >= a ? 1 : 0;
  return settleCurve((t - a) / (b - a));
}

/** Dónde está el círculo en cada instante. */
export function poseAt(t: number, s: Stage, still: boolean): Pose {
  'worklet';
  let p = mixPose(s.cover, s.halves, travel(t, MOVES.dive, still));
  p = mixPose(p, s.pine, travel(t, MOVES.pine, still));
  p = mixPose(p, s.halves, travel(t, MOVES.halves, still));
  p = mixPose(p, s.home, travel(t, MOVES.back, still));
  p = mixPose(p, s.end, travel(t, MOVES.close, still));
  // Portada: las mitades llegan y se encuentran sobre la retícula.
  const meet = 1 - ramp(t, 250, 1150, still);
  // Aprobar: abierto mientras espera, encaja cuando lo apruebas.
  const wait = ramp(t, 10800, 11200, still) - ramp(t, 11650, 12100, still);
  // Al día: desalineado mientras falta un pago, alineado al pagar.
  const owe = ramp(t, 12400, 12800, still) - ramp(t, 13150, 13600, still);
  return {
    cx: p.cx,
    cy: p.cy,
    k: p.k,
    gap: p.gap + meet * 0.75 + wait * 0.14 + owe * 0.03,
    shift: p.shift + meet * 0.35 + owe * 0.2,
    rot: p.rot,
  };
}

/** Avance hacia el corte de «Comparte solo lo que elijas». */
export function keptProgress(t: number, still: boolean): number {
  'worklet';
  return ramp(t, 9450, 10050, still) - ramp(t, 10550, 11000, still);
}

/** Opacidad del círculo: con «reducir movimiento», cada cambio de sitio va tapado por un fundido. */
export function circleOpacity(t: number, still: boolean): number {
  'worklet';
  const first = clamp01((t - 200) / 300);
  if (!still) return first;
  let o = first;
  const moves = [MOVES.dive, MOVES.pine, MOVES.halves, MOVES.back, MOVES.close];
  for (let i = 0; i < moves.length; i++) {
    const mid = (moves[i][0] + moves[i][1]) / 2;
    o = Math.min(o, clamp01((Math.abs(t - mid) - 20) / 220));
  }
  return o;
}

/** ¿Se escribe en claro arriba a la derecha? (fondo verde). `film`: 1 si manda la película. */
export function onPine(t: number, film: number): number {
  'worklet';
  const a = film ? FILM_AT + 40 : 3060;
  const b = film ? FILM_AT + FILM_CREAM_AT : 7200;
  return clamp01((t - a) / 80) * (1 - clamp01((t - b) / 60));
}

/** Tamaño de letra para que la línea más larga ocupe el ancho disponible sin pasarse de `max`. */
export function fitSize(lines: readonly string[], width: number, max: number, min = 28): number {
  const longest = lines.reduce((n, l) => Math.max(n, l.length), 1);
  return Math.round(Math.max(min, Math.min(max, width / (longest * 0.545))));
}

/** Segundo entero (0–16) para medir en qué momento se salta. */
export function secondOf(ms: number): number {
  return Math.min(16, Math.max(0, Math.floor(ms / 1000)));
}
