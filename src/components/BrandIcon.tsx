import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Los diez iconos del kit de marca (Drive: Kit de marca EasyCounts > 4. Iconos), `abierto`, `camara`, `evento`, `meta` y `ver`, con el mismo trazo. */
export type BrandIconName =
  | 'abierto'
  | 'acuerdo'
  | 'aprobar'
  | 'banco'
  | 'evento'
  | 'grupo'
  | 'hijos'
  | 'camara'
  | 'informe'
  | 'meta'
  | 'privado'
  | 'recurrente'
  | 'reparto'
  | 'ticket'
  | 'ver';

const PATHS: Record<BrandIconName, string> = {
  abierto: 'M8 10V7a4 4 0 0 1 7.7-1.5',
  acuerdo: 'M5 5h14v10H9l-4 4zM9 10h6',
  aprobar: 'M8 12.5l2.6 2.5L16 9.5',
  banco: 'M3 10h18L12 4zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18',
  evento: 'M5 6h14v14H5zM5 10.5h14M9 3.5V8M15 3.5V8M9.5 15l1.8 1.8 3.4-3.6',
  grupo: 'M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5M15 14.5c2.8 0 5 1.4 5 4',
  hijos: 'M6 20c0-3.6 2.7-6 6-6s6 2.4 6 6',
  camara: 'M4 8h3l1.6-2.5h6.8L17 8h3v11H4z',
  meta: 'M6 21V4M6 5h11.5l-2.5 3.8 2.5 3.7H6',
  informe: 'M7 3h7l4 4v14H7zM14 3v4h4M10 13h5M10 17h5',
  privado: 'M8 10V7a4 4 0 0 1 8 0v3',
  recurrente: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4',
  reparto: 'M18.6 6.2a8.8 8.8 0 1 0 0 11.6M11 10.2h9.4M11 13.8h9.4',
  ver: 'M2.5 12c2.4-4.2 5.6-6.3 9.5-6.3s7.1 2.1 9.5 6.3c-2.4 4.2-5.6 6.3-9.5 6.3S4.9 16.2 2.5 12z',
  ticket: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
};

/** Icono de trazo del kit: 1,6 px sobre retícula de 24, extremos redondeados, sin relleno. Decorativo. */
export function BrandIcon({ name, color, size = 24 }: { name: BrandIconName; color: string; size?: number }) {
  const p = {
    stroke: color,
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === 'aprobar' ? <Circle cx={12} cy={12} r={9} {...p} /> : null}
      {name === 'ver' ? <Circle cx={12} cy={12} r={3} {...p} /> : null}
      {name === 'camara' ? <Circle cx={12} cy={13.2} r={3.2} {...p} /> : null}
      {name === 'hijos' ? <Circle cx={12} cy={7} r={3} {...p} /> : null}
      {name === 'privado' || name === 'abierto' ? <Rect x={5} y={10} width={14} height={10} rx={3} {...p} /> : null}
      {name === 'grupo' ? (
        <>
          <Circle cx={9} cy={8} r={3} {...p} />
          <Circle cx={17} cy={9} r={2.4} {...p} />
        </>
      ) : null}
      <Path d={PATHS[name]} {...p} />
    </Svg>
  );
}
