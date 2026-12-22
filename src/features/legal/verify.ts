import * as Crypto from 'expo-crypto';

import { GroupError } from '@/features/groups/api';
import { t } from '@/i18n';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import type { LegalContent } from './types';

/** Lo que easycounts responde a cualquiera que tenga la huella. Ni nombres ni conceptos. */
export interface PublicCheck {
  found: boolean;
  intact?: boolean;
  created_at?: string;
  from?: string;
  to?: string;
  currency?: string;
  expenses?: number;
  settlements?: number;
  accepted_cents?: number;
  people?: number;
  people_with_account?: number;
  /** ¿Sigue el registro del grupo donde estaba al emitirlo? null: el informe no lleva registro. */
  chain?: boolean | null;
}

/** Quita lo que se cuela al copiar de un PDF (espacios, saltos, «SHA-256:»). null si no es una huella. */
export function cleanHash(text: string): string | null {
  const h = text
    .replace(/sha-?256\s*:?/i, '')
    .replace(/\s+/g, '')
    .toLowerCase();
  return /^[0-9a-f]{64}$/.test(h) ? h : null;
}

/** La huella va tras «#»: el navegador no la manda al servidor de la web ni queda en sus registros. */
export const buildVerifyUrl = (hash: string, base: string = env.EXPO_PUBLIC_WEB_URL) =>
  `${base.replace(/\/+$/, '')}/verificar#${hash}`;

export const textHash = (text: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);

export async function checkHash(hash: string): Promise<PublicCheck> {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  const { data, error } = await supabase.rpc('verificar_huella', { p_hash: hash });
  if (error) throw error;
  return data as unknown as PublicCheck;
}

/** El contenido de un archivo de datos ya comprobado, o null si no tiene la forma de un informe. */
export function parseReport(text: string): LegalContent | null {
  try {
    const c = JSON.parse(text) as LegalContent;
    return c?.group?.name && c.period && Array.isArray(c.expenses) && Array.isArray(c.members) ? c : null;
  } catch {
    return null;
  }
}

export type Verdict = 'genuine' | 'unknown' | 'altered' | 'chainBroken';

export function verdict(c: PublicCheck): Verdict {
  if (!c.found) return 'unknown';
  if (!c.intact) return 'altered';
  return c.chain === false ? 'chainBroken' : 'genuine';
}
