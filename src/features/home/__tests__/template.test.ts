import { suggestCategory } from '@/features/expenses/suggest';
import type { Expense } from '@/features/expenses/types';
import { GROUP_KINDS } from '@/features/groups/kinds';
import { t } from '@/i18n';

import { byCategory, byDay, totals } from '../month';
import { TEMPLATES } from '../template';
import { partLabel } from '../words';

const e = (id: string, spent_at: string, amount_cents: number, p: Partial<Expense> = {}) =>
  ({
    id,
    spent_at,
    amount_cents,
    created_at: `${spent_at}T10:00:00Z`,
    status: 'accepted',
    category: 'viajes',
    shares: [],
    payers: [],
    ...p,
  }) as unknown as Expense;

describe('cada tipo de grupo tiene su plantilla', () => {
  it.each(GROUP_KINDS)('%s: las pestañas de siempre, en el mismo orden y con el mismo nombre', (k) => {
    const names = TEMPLATES[k].tabs.map((x) => partLabel(k, x));
    expect(['Gastos,Recibos,Acuerdo', 'Gastos,Acuerdo']).toContain(names.join());
    // Sin su pestaña, los recibos no pueden ser una fila que prometa llevar a ella.
    if (!TEMPLATES[k].tabs.includes('receipts')) expect(TEMPLATES[k].signals).not.toContain('receipt');
  });
  it('no hay dos tipos con las mismas filas bajo el saldo', () => {
    const shapes = GROUP_KINDS.map((k) => JSON.stringify(TEMPLATES[k].signals));
    expect(new Set(shapes).size).toBe(GROUP_KINDS.length);
  });
  it.each(GROUP_KINDS)('%s: empieza por la portada, sin repetir nada', (k) => {
    const { tabs, signals, more } = TEMPLATES[k];
    expect(new Set([...tabs, ...more]).size).toBe(tabs.length + more.length);
    expect(new Set(signals).size).toBe(signals.length);
    expect(signals.length).toBeLessThanOrEqual(2);
  });
  it.each(GROUP_KINDS)('%s: propone tres primeros gastos y la app reconoce su categoría', (k) => {
    const first = t.home.starters[k];
    expect(new Set(first).size).toBe(3);
    if (k !== 'otro') expect(first.map((x) => [x, suggestCategory(x, {})]).filter(([, c]) => !c)).toEqual([]);
  });
});

describe('día a día y en qué se va', () => {
  const list = [
    e('a', '2026-12-04', 1001),
    e('b', '2026-12-06', 333, { category: 'restaurantes' }),
    e('c', '2026-12-06', 500, { status: 'pending' }),
    e('d', '2026-12-06', 900, { status: 'rejected' }),
    e('f', '2026-12-05', 250, { category: null }),
  ];
  it('agrupa por día, lo último primero; lo pendiente se ve pero no suma y lo rechazado no sale', () => {
    const days = byDay(list);
    expect(days.map((d) => [d.date, d.cents, d.expenses.map((x) => x.id)])).toEqual([
      ['2026-12-06', 333, ['b', 'c']],
      ['2026-12-05', 250, ['f']],
      ['2026-12-04', 1001, ['a']],
    ]);
  });
  it('los días y las categorías suman justo el total aceptado', () => {
    const { total } = totals(list, null);
    expect(byDay(list).reduce((a, d) => a + d.cents, 0)).toBe(total);
    expect(byCategory(list).reduce((a, c) => a + c.cents, 0)).toBe(total);
  });
  it('ordena las categorías de más a menos y lo que no lleva va a «otros»', () => {
    expect(byCategory(list)).toEqual([
      { category: 'viajes', cents: 1001 },
      { category: 'restaurantes', cents: 333 },
      { category: 'otros', cents: 250 },
    ]);
  });
});
