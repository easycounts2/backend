import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { brand } from '@/theme';

export type TabIconName = 'groups' | 'movements' | 'activity' | 'profile';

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
          {/* El círculo partido: tus grupos son esto. Abierta la pestaña, se llena. */}
          <Path d="M3.2 10.6a8.8 8.8 0 0 1 17.6 0z" {...p} fill={on ? color : 'none'} />
          <Path d="M3.2 13.8a8.8 8.8 0 0 0 17.6 0z" {...p} />
        </>
      )}
      {name === 'movements' && <Path d="M3 10h18L12 4zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" {...p} />}
      {name === 'activity' && (
        <>
          <Circle cx={12} cy={12} r={9} {...p} />
          <Path d="M8 12.5l2.6 2.5L16 9.5" {...p} />
          {dot ? <Circle cx={19} cy={5} r={3.6} fill={brand.alba} /> : null}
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
