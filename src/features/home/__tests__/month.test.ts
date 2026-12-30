import type { Expense, RecurringExpense } from '@/features/expenses/types';

import { addedBy, byChild, comingReceipts, goalPercent, monthGrid, monthReceipts, shiftMonth, totals } from '../month';
import { TEMPLATES } from '../template';

const live = new Set(['yo', 'alex']);
const e = (p: Partial<Expense>): Expense =>
  ({
    id: 'x',
    description: 'x',
    status: 'accepted',
    amount_cents: 1000,
    spent_at: '2026-12-05',
    created_at: '2026-12-05T10:00:00Z',
    created_by: 'u-alex',
    payers: [{ member_id: 'alex', amount_cents: 1000 }],
    shares: [
      { member_id: 'yo', amount_cents: 600 },
      { member_id: 'alex', amount_cents: 400 },
    ],
    approvals: [],
    ...p,
  }) as Expense;
const rule = (p: Partial<RecurringExpense>): RecurringExpense =>
  ({
    id: 'r',
    description: 'Internet',
    amount_cents: 3900,
    payer_member: 'yo',
    members: ['yo', 'alex'],
    weights: [6000, 4000],
    frequency: 'monthly',
    anchor_on: '2026-10-31',
    next_on: '2026-12-31',
    active: true,
    ...p,
  }) as RecurringExpense;

describe('la portada de un grupo', () => {
  it('solo suma lo aceptado, y mi parte', () => {
    const list = [e({}), e({ status: 'pending' }), e({ status: 'rejected' }), e({ status: 'disputed' })];
    expect(totals(list, 'yo')).toEqual({ total: 1000, mine: 600, paid: 0, count: 1 });
  });

  it('en el mes en curso no esconde lo que espera mi decisión de antes', () => {
    const waiting = { status: 'pending', approvals: [{ member_id: 'yo', decision: null }] } as Partial<Expense>;
    const old = e({ id: 'viejo', spent_at: '2026-11-02', ...waiting });
    const list = [
      e({ id: 'dic' }),
      old,
      e({ id: 'nov', spent_at: '2026-11-03' }),
      e({ id: 'mio', created_by: 'u-yo' }),
    ];
    const at = { current: '2026-12-01', userId: 'u-yo', me: 'yo' };
    const ids = (month: string | null, who: 'others' | 'mine' = 'others') =>
      addedBy(list, who, { ...at, month }).map((x) => x.id);
    expect(ids('2026-12-01')).toEqual(['viejo', 'dic']);
    expect(ids('2026-11-01')).toEqual(['viejo', 'nov']);
    expect(ids('2026-12-01', 'mine')).toEqual(['mio']);
    expect(ids(null)).toHaveLength(3);
  });

  it('quien borró su cuenta no convierte su gasto en mío', () => {
    const at = { month: null, current: '2026-12-01', userId: null, me: null };
    expect(addedBy([e({ created_by: null })], 'others', at)).toHaveLength(1);
  });

  it('cambia de mes al cruzar el año y coloca el día 1 en su columna', () => {
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01');
    expect(shiftMonth('2027-01-01', -1)).toBe('2026-12-01');
    const dec = monthGrid('2026-12-01');
    expect(dec[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(dec.flat().filter(Boolean)).toHaveLength(31);
    expect(dec.every((w) => w.length === 7)).toBe(true);
  });

  it('el reparto por hijo suma el total aceptado', () => {
    const m = byChild([e({ child_id: 'lucas' }), e({}), e({ child_id: 'lucas', status: 'pending' })]);
    expect([...m]).toEqual([
      ['lucas', 1000],
      [null, 1000],
    ]);
  });

  it('una meta no llega al 100 % por redondeo', () => {
    expect(goalPercent(54000, 90000)).toBe(60);
    expect(goalPercent(89999, 90000)).toBe(99);
    expect(goalPercent(95000, 90000)).toBe(100);
  });
});

describe('recibos', () => {
  it('el 31 cae en el último día de los meses cortos y las partes suman el total', () => {
    const list = comingReceipts([rule({})], live, 'yo', '2027-02-28');
    expect(list.map((r) => r.date)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28']);
    const other = comingReceipts([rule({})], live, 'alex', '2026-12-31')[0].mine;
    expect(list[0].mine + other).toBe(3900);
  });

  it('en pausa o sin quien paga, no se espera', () => {
    expect(
      comingReceipts([rule({ active: false }), rule({ payer_member: 'fuera' })], live, 'yo', '2027-01-31'),
    ).toEqual([]);
  });

  it('una regla semanal sale todas las veces que quedan', () => {
    const weekly = rule({ frequency: 'weekly', anchor_on: '2026-12-01', next_on: '2026-12-15' });
    expect(monthReceipts([weekly], [], live, 'yo', '2026-12-01').coming.map((r) => r.date)).toEqual([
      '2026-12-15',
      '2026-12-22',
      '2026-12-29',
    ]);
  });

  it('lo ya apuntado no se repite en lo que viene, y lo rechazado no está', () => {
    const paid = e({ id: 'p', recurring_id: 'r', spent_at: '2026-12-31' });
    const no = e({ id: 'n', recurring_id: 'r', status: 'rejected' });
    const { coming, done } = monthReceipts(
      [rule({ next_on: '2027-01-31' })],
      [paid, no, e({})],
      live,
      'yo',
      '2026-12-01',
    );
    expect(coming).toEqual([]);
    expect(done.map((r) => r.key)).toEqual(['p']);
  });
});

it('entre dos casas no hay metas, repaso ni aceptar en bloque', () => {
  const { tabs, signals, acceptAll } = TEMPLATES.coparentalidad;
  expect([...tabs, ...signals]).not.toEqual(expect.arrayContaining(['goals']));
  expect([...tabs, ...signals].some((x) => ['goals', 'goal', 'review'].includes(x))).toBe(false);
  expect(acceptAll).toBe(false);
});
