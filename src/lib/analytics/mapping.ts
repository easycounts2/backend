import type { GroupKind } from '@/features/groups/types';

/** Tipo de grupo de la app → plantilla del catálogo de métricas. */
export const TEMPLATE_OF: Record<
  GroupKind,
  'coparenting' | 'couple' | 'flat' | 'family' | 'trip' | 'friends' | 'other'
> = {
  coparentalidad: 'coparenting',
  pareja: 'couple',
  piso: 'flat',
  familia: 'family',
  viaje: 'trip',
  amigos: 'friends',
  // El catálogo de la base de datos no distingue los eventos.
  evento: 'other',
  otro: 'other',
};
