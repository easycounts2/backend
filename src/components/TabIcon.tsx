import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/theme';

export type TabIconName = 'groups' | 'money' | 'activity' | 'profile';

/** Iconos de trazo propios (1,6 px, puntas redondeadas), coherentes con la marca. */
export function TabIcon({
  name,
  color,
  size = 24,
  on = false,
  dot = false,
}: {
  name: TabIconName;
  color: string;
  size?: number;
  /** Pestaña abierta. */
  on?: boolean;
  /** Algo espera tu decisión. */
  dot?: boolean;
}) {
  const { colors } = useTheme();
  const p = {
    stroke: color,
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'groups' && (
        <>
          {/* El símbolo: tus grupos son esto. Abierta la pestaña, gana cuerpo. */}
          <Path d="M18.6 6.2a8.8 8.8 0 1 0 0 11.6" {...p} strokeWidth={on ? 3 : 1.6} />
          <Path d="M11 9.9h9.4M11 14.1h9.4" {...p} strokeWidth={on ? 2.8 : 1.6} />
        </>
      )}
      {/* Tres columnas, una por cosa que mirar: tu parte, lo puesto y lo que viene. */}
      {name === 'money' && <Path d="M5.5 19.5v-6M12 19.5v-15M18.5 19.5v-10" {...p} strokeWidth={on ? 3 : 2} />}
      {name === 'activity' && (
        <>
          <Path d="M6 16.8V11a6 6 0 0 1 12 0v5.8l1.5 1.7h-15zM10 21.2h4" {...p} fill={on && !dot ? color : 'none'} />
          {dot ? <Circle cx={18.4} cy={5.2} r={3.6} fill={colors.accent} /> : null}
        </>
      )}
      {name === 'profile' && (
        <>
          <Circle cx={12} cy={8.5} r={3.5} {...p} fill={on ? color : 'none'} />
          <Rect x={4.5} y={14.5} width={15} height={6} rx={3} {...p} fill={on ? color : 'none'} />
        </>
      )}
    </Svg>
  );
}
