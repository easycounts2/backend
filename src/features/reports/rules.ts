import { env } from '@/lib/env';

/** Los mismos códigos que admite el servidor (private.reports). Los dos últimos, solo en el formulario público. */
export const REASONS = ['acoso', 'amenazas', 'datos', 'imagen', 'falso', 'otro'] as const;
export const PUBLIC_REASONS = ['oponerse', ...REASONS, 'recurso'] as const;
export type Reason = (typeof PUBLIC_REASONS)[number];

export const isPublicReason = (v: unknown): v is Reason => (PUBLIC_REASONS as readonly unknown[]).includes(v);

/** «a1b2c 3d4e5», pegado con espacios o sin guion, es la misma referencia. null si no puede serlo. */
export function cleanReference(input: string): string | null {
  const x = input.replace(/[^0-9a-z]/gi, '').toUpperCase();
  return /^[0-9A-F]{10}$/.test(x) ? `${x.slice(0, 5)}-${x.slice(5)}` : null;
}

/** La página que explica a alguien sin cuenta qué se guarda. Sin nombres ni grupo en la dirección. */
export const noticeUrl = (base: string = env.EXPO_PUBLIC_WEB_URL) => `${base.replace(/\/+$/, '')}/sin-cuenta`;
