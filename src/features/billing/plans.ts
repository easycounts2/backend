/**
 * Pase de grupo: qué es gratis, qué es Premium y si un grupo lo tiene ahora.
 * Las reglas de verdad viven en el servidor (public.es_premium); esto solo decide qué enseñar.
 * Con el interruptor apagado, todo es gratis para todos.
 */
import { BANK_READY } from '@/features/bank/available';

export interface BillingConfig {
  enabled: boolean;
  monthly_cents: number;
  yearly_cents: number;
  currency: string;
  trial_days: number;
  beta_open: boolean;
  beta_days: number;
  referral_days: number;
}

export type PremiumSource = 'trial' | 'beta' | 'referral' | 'store' | 'stripe' | 'gift';

export interface Entitlement {
  premium_until: string;
  source: PremiumSource;
}

/** Funciones Premium (lo demás es gratis para siempre). */
export const PREMIUM_FEATURES = ['bank', 'receipts', 'advancedApproval', 'reports', 'stats', 'shareSummary'] as const;
export type PremiumFeature = (typeof PREMIUM_FEATURES)[number];

/** Lo que el pase da hoy. El banco no se anuncia hasta que haya un proveedor conectado: hoy solo hay lista de espera. */
export const INCLUDED_NOW: readonly PremiumFeature[] = PREMIUM_FEATURES.filter((f) => BANK_READY || f !== 'bank');

export const FREE_CONFIG: BillingConfig = {
  enabled: false,
  monthly_cents: 499,
  yearly_cents: 3999,
  currency: 'EUR',
  trial_days: 30,
  beta_open: false,
  beta_days: 90,
  referral_days: 30,
};

export function hasPremium(config: BillingConfig, ent: Entitlement | null, now = new Date()): boolean {
  if (!config.enabled) return true;
  return Boolean(ent && new Date(ent.premium_until).getTime() > now.getTime());
}

/** Días que quedan (redondeando hacia arriba); 0 si no hay pase o ya caducó. */
export function daysLeft(ent: Entitlement | null, now = new Date()): number {
  if (!ent) return 0;
  const ms = new Date(ent.premium_until).getTime() - now.getTime();
  return ms > 0 ? Math.ceil(ms / 86_400_000) : 0;
}

/** Ahorro del plan anual frente a 12 meses, en porcentaje entero (39,99 vs 59,88 → 33). */
export function yearlySavingPercent(config: BillingConfig): number {
  const twelve = config.monthly_cents * 12;
  return twelve > config.yearly_cents ? Math.floor(((twelve - config.yearly_cents) * 100) / twelve) : 0;
}

/** Normaliza un código de invitación tal como lo escribe una persona. */
export function normalizeReferralCode(raw: string): string | null {
  const c = raw.trim().toUpperCase().replace(/\s+/g, '');
  return /^[A-Z0-9]{6,10}$/.test(c) ? c : null;
}
