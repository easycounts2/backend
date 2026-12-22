import type { GroupKind } from '@/features/groups/types';

import { BrandIcon, type BrandIconName } from './BrandIcon';
import { CategoryIcon } from './CategoryIcon';

const BRAND: Partial<Record<GroupKind, BrandIconName>> = {
  pareja: 'reparto',
  coparentalidad: 'hijos',
  familia: 'grupo',
  amigos: 'grupo',
  otro: 'acuerdo',
};

/** Icono del tipo de grupo: los del kit y, para piso y viaje, los de esas categorías de gasto. */
export function GroupKindIcon({ kind, color, size = 24 }: { kind: GroupKind; color: string; size?: number }) {
  const name = BRAND[kind];
  if (name) return <BrandIcon name={name} color={color} size={size} />;
  return <CategoryIcon name={kind === 'viaje' ? 'viajes' : 'casa'} color={color} size={size} />;
}
