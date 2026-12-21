import type { Expense } from '@/features/expenses/types';

import {
  budgetProgress,
  closableMonths,
  groupPresets,
  monthOf,
  parsePercent,
  presetFor,
  presetTotal,
  previousMonth,
  shortHash,
} from '../rules';
import type { Budget } from '../types';

const e = (p: Partial<Expense>): Expense =>
  ({ id: 'x', category: null, amount_cents: 0, status: 'accepted', spent_at: '2026-12-05', ...p }) as Expense;

describe('reparto pactado', () => {
  const presets = groupPresets([
    { group_id: 'g', category: 'salud', child_id: null, member_id: 'a', basis_points: 5000 },
    { group_id: 'g', category: 'salud', child_id: null, member_id: 'b', basis_points: 5000 },
    { group_id: 'g', category: null, child_id: 'lucas', member_id: 'a', basis_points: 6000 },
    { group_id: 'g', category: null, child_id: 'lucas', member_id: 'b', basis_points: 4000 },
    { group_id: 'g', category: 'salud', child_id: 'lucas', member_id: 'a', basis_points: 7000 },
    { group_id: 'g', category: 'salud', child_id: 'lucas', member_id: 'b', basis_points: 3000 },
  ]);

  it('agrupa por combinación', () => {
    expect(presets).toHaveLength(3);
    expect(presets.every((p) => presetTotal(p.values) === 10000)).toBe(true);
  });

  it('gana el más concreto', () => {
    expect(presetFor(presets, 'salud', 'lucas')?.values.a).toBe(7000);
    expect(presetFor(presets, 'ropa', 'lucas')?.values.a).toBe(6000);
    expect(presetFor(presets, 'salud', 'marta')?.values.a).toBe(5000);
    expect(presetFor(presets, 'salud', null)?.values.a).toBe(5000);
    expect(presetFor(presets, 'ropa', null)).toBeNull();
    expect(presetFor(presets, null, null)).toBeNull();
  });

  it('lee porcentajes con coma', () => {
    expect(parsePercent('60')).toBe(6000);
    expect(parsePercent('33,33')).toBe(3333);
    expect(parsePercent('100')).toBe(10000);
    expect(parsePercent('100,01')).toBeNull();
    expect(parsePercent('-5')).toBeNull();
    expect(parsePercent('abc')).toBeNull();
    expect(parsePercent('')).toBeNull();
  });
});

describe('meses', () => {
  it('normaliza y retrocede', () => {
    expect(monthOf('2026-12-21')).toBe('2026-12-01');
    expect(previousMonth('2026-12-01')).toBe('2026-11-01');
    expect(previousMonth('2027-01-01')).toBe('2026-12-01');
  });

  it('solo meses terminados, con gastos y sin cerrar', () => {
    const expenses = [
      e({ spent_at: '2026-12-02' }),
      e({ spent_at: '2026-11-30' }),
      e({ spent_at: '2026-10-01' }),
      e({ spent_at: '2026-09-15' }),
    ];
    expect(closableMonths(expenses, ['2026-10-01'], '2026-12-21')).toEqual(['2026-11-01', '2026-09-01']);
  });
});

describe('presupuesto', () => {
  const budgets: Budget[] = [
    { id: '1', group_id: 'g', category: 'salud', amount_cents: 10000 },
    { id: '2', group_id: 'g', category: null, amount_cents: 50000 },
  ];
  const expenses = [
    e({ category: 'salud', amount_cents: 6000 }),
    e({ category: 'salud', amount_cents: 2500, status: 'pending' }),
    e({ category: 'salud', amount_cents: 9000, status: 'rejected' }),
    e({ category: 'salud', amount_cents: 9000, status: 'disputed' }),
    e({ category: 'ropa', amount_cents: 45000 }),
    e({ category: 'salud', amount_cents: 99999, spent_at: '2026-11-30' }),
  ];

  it('suma aceptados y pendientes del mes', () => {
    const [total, salud] = budgetProgress(budgets, expenses, '2026-12-01');
    expect(total.budget.category).toBeNull();
    expect(total.spentCents).toBe(53500);
    expect(total.level).toBe('over');
    expect(salud.spentCents).toBe(8500);
    expect(salud.level).toBe('near');
  });

  it('sin gastos va bien', () => {
    expect(budgetProgress(budgets, [], '2026-12-01').every((p) => p.level === 'ok' && p.spentCents === 0)).toBe(true);
  });
});

it('huella corta legible', () => {
  expect(shortHash('a1b2c3d4e5f60718293a4b5c6d7e8f90')).toBe('a1b2 c3d4 e5f6 0718');
});
