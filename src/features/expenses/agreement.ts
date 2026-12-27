/**
 * Contar sin preguntar solo empieza con el sí de todas las personas con cuenta. Quién falta lo dice el servidor
 * (acuerdo_reglas); aquí solo se lee, para que la app no prometa que un gasto cuenta cuando va a pedir permiso.
 */
import type { ApprovalRule } from './types';

export interface AgreementItem {
  /** Regla, o null si es «aceptar gastos automáticamente». */
  rule: string | null;
  /** Miembros que aún no la han aceptado. Vacío: en marcha. */
  missing: string[];
}

export interface RulesAgreement {
  required: boolean;
  /** Huella de lo que se está viendo: se manda al aceptar. */
  hash: string;
  items: AgreementItem[];
}

/** Sin saberlo (sin conexión, por ejemplo) no se da por hecho. */
export const isRunning = (a: RulesAgreement | null, rule: string | null) =>
  a?.items.some((i) => i.rule === rule && i.missing.length === 0) ?? false;

/** Las reglas como se aplican hoy: la que espera el sí de alguien pide permiso. */
export const rulesInForce = (rules: readonly ApprovalRule[], a: RulesAgreement | null): ApprovalRule[] =>
  rules.map((r) => (r.mode === 'ask' || isRunning(a, r.id) ? r : { ...r, mode: 'ask', doc_days: null }));

/** Quién falta, sin repetir. */
export const missingMembers = (a: RulesAgreement | null): string[] => [
  ...new Set((a?.items ?? []).flatMap((i) => i.missing)),
];

export const waitsForMe = (a: RulesAgreement | null, meId: string | null | undefined) =>
  !!meId && missingMembers(a).includes(meId);
