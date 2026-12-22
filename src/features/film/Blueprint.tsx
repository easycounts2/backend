import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, Path, Pattern, Rect } from 'react-native-svg';

import { film } from '@/theme';

import { CIRCLE, FRAME } from './timeline';

const ink = film.green;

/** Cuadrícula de papel técnico, a pantalla completa. */
export const Paper = memo(function Paper({ s, x, y, color }: { s: number; x: number; y: number; color: string }) {
  const cell = 28 * s;
  // Un nombre por color: en web los identificadores de SVG son de toda la página.
  const id = `papel-${color.slice(1)}`;
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <Pattern id={id} width={cell} height={cell} patternUnits="userSpaceOnUse" x={x} y={y + 24 * s}>
          <Path d={`M ${cell} 0 H 0 V ${cell}`} fill="none" stroke={color} strokeWidth={0.6} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
});

/** Regla con flechas en los extremos y marcas, como en la pieza original. */
function ruler(x1: number, y1: number, x2: number, y2: number, ticks: number) {
  const flat = y1 === y2;
  const a = flat
    ? `M ${x1} ${y1} l 11 -5 v 10 z M ${x2} ${y2} l -11 -5 v 10 z`
    : `M ${x1} ${y1} l -5 11 h 10 z M ${x2} ${y2} l -5 -11 h 10 z`;
  let marks = '';
  for (let i = 1; i <= ticks; i++) {
    const k = i / (ticks + 1);
    const len = i % 4 === 0 ? 14 : 8;
    marks += flat ? `M ${x1 + (x2 - x1) * k} ${y1} v ${-len} ` : `M ${x1} ${y1 + (y2 - y1) * k} h ${-len} `;
  }
  return { line: `M ${x1} ${y1} L ${x2} ${y2} ${marks}`, arrows: a };
}
const RULERS = [
  ruler(186, 304, 538, 304, 22),
  ruler(170, 976, 566, 976, 24),
  ruler(56, 28, 56, 302, 15),
  ruler(680, 340, 680, 944, 0),
  ruler(18, 480, 18, 944, 0),
];

/** Trazos que crecen desde el centro del círculo: se dibujan solo con `transform`. */
function Stroke({
  s,
  clock,
  at,
  angle,
  length,
}: {
  s: number;
  clock: SharedValue<number>;
  at: number;
  angle: number;
  length: number;
}) {
  const style = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (clock.get() - at) / 360));
    return { transform: [{ rotate: `${angle}deg` }, { scaleX: 1 - (1 - p) * (1 - p) * (1 - p) }] };
  });
  return (
    <Animated.View
      style={[
        styles.stroke,
        { left: (360 - length) * s, top: 640 * s - 0.5, width: length * 2 * s, backgroundColor: ink },
        style,
      ]}
    />
  );
}

// Los relojes se leen dentro de cada estilo, no en funciones auxiliares: en web, Reanimated solo se
// suscribe a los valores que ve directamente en él.
const fade = (now: number, from: number, to: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (now - from) / (to - from)));
};

/** El plano técnico del que nace el logo. Calcado del arranque de la pieza original. */
export function Blueprint({ s, clock }: { s: number; clock: SharedValue<number> }) {
  const orbit = useAnimatedStyle(() => {
    const p = fade(clock.get(), 120, 620);
    return { opacity: p, transform: [{ rotate: `${(1 - p) * -40}deg` }] };
  });
  const marks = useAnimatedStyle(() => ({ opacity: fade(clock.get(), 320, 640) }));
  const box = { width: FRAME.w * s, height: FRAME.h * s };
  return (
    <View style={[StyleSheet.absoluteFill, box]}>
      <Stroke s={s} clock={clock} at={0} angle={90} length={640} />
      <Stroke s={s} clock={clock} at={80} angle={0} length={338} />
      <Stroke s={s} clock={clock} at={140} angle={45} length={468} />
      <Stroke s={s} clock={clock} at={200} angle={-45} length={468} />
      <Animated.View style={[StyleSheet.absoluteFill, box, orbit]}>
        <Svg {...box} viewBox={`0 0 ${FRAME.w} ${FRAME.h}`}>
          <Circle cx={360} cy={640} r={280} fill="none" stroke={ink} strokeWidth={1.2} strokeDasharray="9 6" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, box, marks]}>
        <Svg {...box} viewBox={`0 0 ${FRAME.w} ${FRAME.h}`}>
          <G fill="none" stroke={ink} strokeWidth={1.2}>
            {RULERS.map((r) => (
              <Path key={r.line} d={r.line} />
            ))}
            <Rect x={160} y={440} width={400} height={400} strokeDasharray="7 5" opacity={0.6} />
            {[
              [162, 442, 16],
              [558, 442, 16],
              [360, 920, 14],
              [80, 640, 12],
              [640, 640, 12],
              [623, 1187, 44],
            ].map(([cx, cy, r]) => (
              <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
            ))}
            <Path d="M 86 30 Q 134 44 152 106 M 606 116 Q 566 140 575 192 M 683 137 Q 664 204 613 233 M 88 1144 L 142 1228 M 86 1138 H 184" />
            {[
              [623, 52],
              [197, 1115],
              [623, 1187],
              [16, 640],
            ].map(([x, y]) => (
              <G key={`${x}+${y}`}>
                <Line x1={x - 12} x2={x + 12} y1={y} y2={y} />
                <Line x1={x} x2={x} y1={y - 12} y2={y + 12} />
              </G>
            ))}
          </G>
          {RULERS.map((r) => (
            <Path key={r.arrows} d={r.arrows} fill={ink} />
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Órbitas del metraje, para la versión nativa: el círculo nunca flota en un fondo vacío. */
export const Orbits = memo(function Orbits({ s }: { s: number }) {
  const c = CIRCLE.allSquare;
  const box = { width: FRAME.w * s, height: FRAME.h * s };
  const ring = (r: number, opacity: number, dash?: string) => (
    <Circle cx={c.x} cy={c.y} r={r} strokeDasharray={dash} opacity={opacity} />
  );
  return (
    <Svg {...box} viewBox={`0 0 ${FRAME.w} ${FRAME.h}`} style={styles.overflow}>
      <G fill="none" stroke={film.cream} strokeWidth={1.4}>
        {ring(214, 0.5, '2 9')}
        {ring(262, 0.26)}
        {ring(348, 0.16)}
        {ring(470, 0.1)}
        <Line x1={c.x} x2={c.x} y1={c.y + 176} y2={c.y + 620} opacity={0.3} />
        <Line x1={c.x - 340} x2={c.x - 176} y1={c.y} y2={c.y} opacity={0.3} />
        <Line x1={c.x + 176} x2={c.x + 340} y1={c.y} y2={c.y} opacity={0.3} />
        <Path d={`M ${c.x} ${c.y + 262} A 262 262 0 0 0 ${c.x + 262} ${c.y}`} stroke={film.alba} strokeWidth={3} />
      </G>
      <Circle cx={c.x + 262} cy={c.y} r={7} fill={film.alba} />
      <Circle cx={c.x - 246} cy={c.y + 246} r={6} fill={film.cream} opacity={0.7} />
      <Circle cx={c.x} cy={c.y + 470} r={5} fill={film.alba} />
    </Svg>
  );
});

const styles = StyleSheet.create({ stroke: { position: 'absolute', height: 1 }, overflow: { overflow: 'visible' } });
