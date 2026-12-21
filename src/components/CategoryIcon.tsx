import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { type CategoryId, isCategory } from '@/features/expenses/categories';

/** Iconos de categoría con el mismo trazo que los de las pestañas (1,7 px, puntas redondeadas). */
export function CategoryIcon({ name, color, size = 22 }: { name: string | null; color: string; size?: number }) {
  const id: CategoryId = isCategory(name) ? name : 'otros';
  const p = {
    stroke: color,
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {id === 'supermercado' && (
        <>
          <Path d="M3 4h2.5l2.2 10.5h10.8L20.5 7H7" {...p} />
          <Circle cx={9.5} cy={19} r={1.4} {...p} />
          <Circle cx={17} cy={19} r={1.4} {...p} />
        </>
      )}
      {id === 'casa' && <Path d="M4 11l8-7 8 7M6.5 9.5V20h11V9.5M10 20v-5h4v5" {...p} />}
      {id === 'alquiler' && (
        <>
          <Circle cx={8} cy={12} r={3.5} {...p} />
          <Path d="M11.5 12H21M17.5 12v3M20.5 12v2" {...p} />
        </>
      )}
      {id === 'restaurantes' && (
        <Path d="M7 3v8M5 3v5a2 2 0 004 0V3M7 11v10M16 21V3c-2.2 1.2-3 3.5-3 6.5V13h3" {...p} />
      )}
      {id === 'transporte' && (
        <>
          <Rect x={4} y={5} width={16} height={11} rx={2.5} {...p} />
          <Path d="M4 11h16M7.5 19l1-3M16.5 19l-1-3" {...p} />
          <Circle cx={8} cy={13.5} r={0.6} {...p} />
          <Circle cx={16} cy={13.5} r={0.6} {...p} />
        </>
      )}
      {id === 'viajes' && (
        <>
          <Rect x={5} y={7} width={14} height={13} rx={2} {...p} />
          <Path d="M9 7V4.5h6V7M9 11v5M15 11v5" {...p} />
        </>
      )}
      {id === 'ocio' && (
        <>
          <Rect x={3.5} y={7} width={17} height={10} rx={3} {...p} />
          <Path d="M8 10.5v3M6.5 12h3M15 11h.01M17 13h.01" {...p} />
        </>
      )}
      {id === 'salud' && (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={4} {...p} />
          <Path d="M12 8v8M8 12h8" {...p} />
        </>
      )}
      {id === 'educacion' && (
        <Path
          d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c1.5 1.5 3.4 2.2 5.5 2.2s4-.7 5.5-2.2v-4.5M21.5 9.5v5"
          {...p}
        />
      )}
      {id === 'ropa' && <Path d="M9 4l3 2.5L15 4l5 3-2 4-2-1v10H8V10l-2 1-2-4z" {...p} />}
      {id === 'regalos' && (
        <>
          <Rect x={4} y={9} width={16} height={11} rx={1.5} {...p} />
          <Path
            d="M3 9h18M12 9v11M12 9c-1.5-3-5-3.5-5-1.2C7 9 12 9 12 9zM12 9c1.5-3 5-3.5 5-1.2C17 9 12 9 12 9z"
            {...p}
          />
        </>
      )}
      {id === 'otros' && (
        <>
          <Circle cx={6} cy={12} r={1.3} {...p} />
          <Circle cx={12} cy={12} r={1.3} {...p} />
          <Circle cx={18} cy={12} r={1.3} {...p} />
        </>
      )}
    </Svg>
  );
}
