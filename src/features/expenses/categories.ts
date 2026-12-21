import { t } from '@/i18n/es';

/** Categorías de gasto. El id se guarda en la base de datos; el texto sale de i18n. */
export const CATEGORY_IDS = [
  'supermercado',
  'casa',
  'alquiler',
  'restaurantes',
  'transporte',
  'viajes',
  'ocio',
  'salud',
  'educacion',
  'ropa',
  'regalos',
  'otros',
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

export function isCategory(v: string | null | undefined): v is CategoryId {
  return !!v && (CATEGORY_IDS as readonly string[]).includes(v);
}

export function categoryLabel(v: string | null | undefined): string {
  return isCategory(v) ? t.expenses.categories[v] : t.expenses.categories.otros;
}
