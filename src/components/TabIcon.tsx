import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type TabIconName = 'groups' | 'movements' | 'activity' | 'profile';

/** Iconos de trazo propios (1,6 px, puntas redondeadas), coherentes con la marca. */
export function TabIcon({ name, color, size = 24 }: { name: TabIconName; color: string; size?: number }) {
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
          <Circle cx={9} cy={8} r={3} {...p} />
          <Circle cx={17} cy={9} r={2.4} {...p} />
          <Path d="M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5M15 14.5c2.8 0 5 1.4 5 4" {...p} />
        </>
      )}
      {name === 'movements' && <Path d="M3 10h18L12 4zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" {...p} />}
      {name === 'activity' && (
        <>
          <Circle cx={12} cy={12} r={9} {...p} />
          <Path d="M8 12.5l2.6 2.5L16 9.5" {...p} />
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
