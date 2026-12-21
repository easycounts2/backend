import type { GroupKind } from '@/features/groups/types';

/** Tipo de grupo de la app → plantilla del catálogo de métricas. */
export const TEMPLATE_OF: Record<GroupKind, 'coparenting' | 'couple' | 'flat' | 'trip' | 'friends' | 'other'> = {
  coparentalidad: 'coparenting',
  pareja: 'couple',
  piso: 'flat',
  viaje: 'trip',
  amigos: 'friends',
  otro: 'other',
};
