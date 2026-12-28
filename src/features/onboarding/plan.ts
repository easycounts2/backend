/**
 * Onboarding de dos preguntas, todas saltables (prompt, 4.3); la tercera, solo cuando haya banco:
 * ¿con quién compartes?, ¿qué reparto por defecto?, ¿empiezas a mano o conectas el banco?
 * Lo que se responde precarga el grupo nuevo con reglas sensatas; nada se guarda en el servidor.
 */
import { BANK_READY } from '@/features/bank/available';
import { GROUP_KINDS } from '@/features/groups/kinds';
import type { GroupKind } from '@/features/groups/types';

export type SplitChoice = 'equal' | 'percent';
export type StartChoice = 'manual' | 'bank';
export type Answers = { who: GroupKind | null; split: SplitChoice | null; start: StartChoice | null };
export type Step = keyof Answers;
export const STEPS: readonly Step[] = BANK_READY ? ['who', 'split', 'start'] : ['who', 'split'];

export const emptyAnswers: Answers = { who: null, split: null, start: null };

/** Reparto por defecto que sugiere cada plantilla si la persona no elige. */
export function suggestedSplit(kind: GroupKind | null): SplitChoice {
  return kind === 'coparentalidad' ? 'percent' : 'equal';
}

/** Qué se precarga en «Nuevo grupo». */
export function groupPreset(a: Answers) {
  const kind: GroupKind = a.who ?? 'otro';
  return {
    kind,
    /** En coparentalidad, los extraordinarios se aprueban antes (umbral de la plantilla). */
    requiresApproval: kind === 'coparentalidad',
    split: a.split ?? suggestedSplit(a.who),
    start: a.start ?? 'manual',
  };
}

export type Preset = ReturnType<typeof groupPreset>;

/** Parámetros de ruta para «Nuevo grupo» (todo cadenas). */
export function presetParams(p: Preset): Record<string, string> {
  return { kind: p.kind, split: p.split, start: p.start, from: 'onboarding' };
}

/** Lee los parámetros de vuelta, ignorando lo que no sea válido. */
export function readPreset(params: Record<string, string | string[] | undefined>): Partial<Preset> | null {
  if (params.from !== 'onboarding') return null;
  const kind = GROUP_KINDS.find((k) => k === params.kind);
  const split = params.split === 'percent' || params.split === 'equal' ? params.split : undefined;
  const start = params.start === 'bank' || params.start === 'manual' ? params.start : undefined;
  return { kind, split, start, requiresApproval: kind === 'coparentalidad' };
}
