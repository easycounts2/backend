import type { CurrencyCode } from '@/domain';
import type { Expense } from '@/features/expenses/types';
import type { NextStep } from '@/features/ledger/nextStep';

/** Los mismos datos reales para las tres direcciones. */
export interface Datos {
  id: string;
  nombre: string;
  tipo: string;
  divisa: CurrencyCode;
  neto: number;
  paso: NextStep;
  apart: number;
  shift: number;
  gastos: Expense[];
  quien: (id: string) => string;
  personas: string[];
}
