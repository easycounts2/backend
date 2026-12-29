import type { CategoryId } from '@/features/expenses/categories';
import type { GroupKind } from '@/features/groups/types';

import { BrandIcon, type BrandIconName } from './BrandIcon';
import { CategoryIcon } from './CategoryIcon';

/** Uno distinto por tipo. Sin el símbolo de la marca («reparto»): al lado del grande parecía el logo repetido. */
const BRAND: Partial<Record<GroupKind, BrandIconName>> = {
  pareja: 'grupo',
  coparentalidad: 'acuerdo',
  familia: 'hijos',
  evento: 'evento',
  otro: 'ticket',
};
const CATEGORY: Partial<Record<GroupKind, CategoryId>> = { piso: 'casa', viaje: 'viajes', amigos: 'ocio' };

/** Icono del tipo de grupo: los del kit y, si no hay, el de una categoría de gasto. */
export function GroupKindIcon({ kind, color, size = 24 }: { kind: GroupKind; color: string; size?: number }) {
  const name = BRAND[kind];
  if (name) return <BrandIcon name={name} color={color} size={size} />;
  return <CategoryIcon name={CATEGORY[kind] ?? 'otros'} color={color} size={size} />;
}
