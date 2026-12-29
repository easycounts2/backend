import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/theme';

export type TabIconName = 'groups' | 'activity' | 'profile';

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
      {name === 'activity' && (
        <>
          {/* Ida y vuelta. Con aviso, la línea de arriba se acorta para no tocar el punto. */}
          <Path d={`M${dot ? 15.5 : 20.5} 8.8H3.5M7 5.3L3.5 8.8 7 12.3`} {...p} />
          <Path d="M3.5 16.2h17M17 12.7l3.5 3.5-3.5 3.5" {...p} />
          {dot ? <Circle cx={19} cy={5} r={3.6} fill={colors.accent} /> : null}
        </>
      )}
      {name === 'profile' && (
        <>
          <Circle cx={12} cy={8.5} r={3.5} {...p} />
          <Rect x={4.5} y={14.5} width={15} height={6} rx={3} {...p} />
        </>
      )}
    </Svg>
  );
}
