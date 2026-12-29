import type { Expense, RecurringExpense } from '@/features/expenses/types';
import type { Group } from '@/features/groups/types';
import type { Slice } from '@/features/home/money';

import { personalDays } from '../calendar';
import {
  currenciesOf,
  fixedDates,
  fixedRows,
  itemsBetween,
  leadOf,
  monthlyCents,
  monthView,
  nextDate,
  occurrence,
  pace,
  perDay,
  yearView,
} from '../rules';
import type { Entry, Fixed, PersonalData } from '../types';

const today = '2026-12-18';
const who = { userId: 'u1', month: '2026-12-01', today, currency: 'EUR' };
const fixed = (id: string, x: Partial<Fixed> = {}): Fixed => ({
  id,
  kind: 'gasto',
  concept: id,
  amount_cents: 3000,
  currency: 'EUR',
  category: 'ocio',
  every: 'mes',
  anchor_on: '2026-01-05',
  starts_on: '2026-01-05',
  ends_on: null,
  ...x,
});
const entry = (id: string, x: Partial<Entry> = {}): Entry => ({
  id,
  kind: 'gasto',
  concept: id,
  amount_cents: 1000,
  currency: 'EUR',
  category: 'ropa',
  on_date: '2026-12-10',
  fixed_id: null,
  fixed_on: null,
  ...x,
});
const data = (x: Partial<PersonalData> = {}): PersonalData => ({
  entries: [],
  fixed: [],
  limits: [],
  goals: [],
  aside: [],
  ...x,
});
const expense = (cents: number, mine: number, status = 'accepted', spent_at = '2026-12-03') =>
  ({
    status,
    spent_at,
    category: 'supermercado',
    amount_cents: cents,
    payers: [{ member_id: 'a', amount_cents: cents }],
    shares: [
      { member_id: 'a', amount_cents: mine },
      { member_id: 'b', amount_cents: cents - mine },
    ],
  }) as unknown as Expense;
const slice = (expenses: Expense[], currency = 'EUR'): Slice => ({
  group: {
    id: 'g1',
    name: 'Casa',
    currency,
    members: [
      { id: 'a', user_id: 'u1', left_at: null },
      { id: 'b', user_id: 'u2', left_at: null },
    ],
  } as unknown as Group,
  expenses,
  balances: [],
  rules: [
    {
      id: 'r1',
      description: 'Luz',
      category: 'casa',
      amount_cents: 7001,
      payer_member: 'b',
      members: ['a', 'b'],
      weights: null,
      frequency: 'monthly',
      anchor_on: '2026-11-28',
      next_on: '2026-12-28',
      active: true,
    } as unknown as RecurringExpense,
  ],
});

describe('cuándo toca un fijo', () => {
  it('el 31 cae en el último día de los meses cortos y vuelve al 31', () => {
    expect([1, 2, 3].map((n) => occurrence('2027-01-31', 'mes', n))).toEqual([
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
    expect(occurrence('2028-02-29', 'ano', 1)).toBe('2029-02-28');
    expect(occurrence('2026-11-30', 'bimestre', 1)).toBe('2027-01-30');
    expect(occurrence('2026-11-30', 'trimestre', 1)).toBe('2027-02-28');
    expect(occurrence('2026-12-28', 'semana', 1)).toBe('2027-01-04');
  });
  it('solo cuenta entre que empieza y que acaba', () => {
    const f = fixed('x', { starts_on: '2026-03-01', ends_on: '2026-05-04' });
    expect(fixedDates(f, '2026-01-01', '2026-12-31')).toEqual(['2026-03-05', '2026-04-05']);
    expect(nextDate(f, '2026-04-06')).toBeNull();
    expect(nextDate(fixed('y'), today)).toBe('2027-01-05');
    expect(nextDate(fixed('y'), '2027-01-05')).toBe('2027-01-05');
  });
  it('corregir una vez sustituye a esa vez, aunque se cobre otro mes', () => {
    const once = entry('e', { amount_cents: 4200, fixed_id: 'luz', fixed_on: '2026-12-05', on_date: '2027-01-02' });
    const d = data({ fixed: [fixed('luz')], entries: [once] });
    expect(itemsBetween(d, '2026-12-01', '2026-12-31', today)).toEqual([]);
    expect(itemsBetween(d, '2027-01-01', '2027-01-31', today).map((i) => i.cents)).toEqual([4200, 3000]);
  });
});

describe('el mes', () => {
  const d = data({
    fixed: [
      fixed('Nómina', {
        kind: 'ingreso',
        amount_cents: 180001,
        category: null,
        anchor_on: '2026-01-28',
        starts_on: '2026-01-28',
      }),
      fixed('Gimnasio'),
      fixed('Seguro', {
        amount_cents: 9999,
        category: 'salud',
        anchor_on: '2025-12-30',
        starts_on: '2025-12-30',
        every: 'ano',
      }),
    ],
    entries: [entry('Zapatos', { amount_cents: 5990 }), entry('Taxi', { currency: 'USD' })],
    goals: [
      {
        id: 'm',
        name: 'Colchón',
        target_cents: 100000,
        currency: 'EUR',
        by_date: null,
        archived: false,
        saved_cents: 15000,
      },
    ],
    aside: [
      { id: '1', goal_id: 'm', amount_cents: 20000, on_date: '2026-12-02' },
      { id: '2', goal_id: 'm', amount_cents: -5000, on_date: '2026-12-09' },
      { id: '3', goal_id: 'm', amount_cents: 7000, on_date: '2026-11-09' },
    ],
  });
  const slices = [slice([expense(1001, 501), expense(900, 450, 'pending'), expense(800, 400, 'rejected')])];
  const v = monthView(d, slices, who);
  it('entra = gastado + por llegar + apartado + lo que queda', () => {
    const { sums: s } = v;
    expect(s.in).toBe(180001);
    // Gimnasio, zapatos y su parte aceptada del grupo.
    expect(s.spent).toBe(3000 + 5990 + 501);
    // El seguro del día 30 y su parte de la luz (7001 entre dos: el céntimo suelto, a la primera).
    expect(s.coming).toBe(9999 + 3501);
    expect(s.aside).toBe(15000);
    expect(s.spent + s.coming + s.aside + s.left).toBe(s.in);
    expect(v.expected).toBe(180001);
  });
  it('lo pendiente del grupo se dice y no cuenta; lo rechazado, ni eso', () => expect(v.sums.waiting).toBe(450));
  it('las categorías suman lo que sale, al céntimo', () => {
    expect(v.byCategory.reduce((a, c) => a + c.cents, 0)).toBe(v.sums.out);
    expect(v.byCategory.find((c) => c.category === 'casa')?.cents).toBe(3501);
  });
  it('cada divisa va por su lado', () => {
    expect(monthView(d, slices, { ...who, currency: 'USD' }).sums).toMatchObject({ in: 0, spent: 1000, left: -1000 });
    expect(currenciesOf(d, slices)).toEqual(['EUR', 'USD']);
    expect(currenciesOf(data(), [])).toEqual(['EUR']);
  });
  it('quien no está en el grupo no cuenta nada suyo', () =>
    expect(monthView(data(), slices, { ...who, userId: 'otro' }).empty).toBe(true));
  it('el año no resta lo apartado y la media solo mira meses acabados con ingresos', () => {
    const y = yearView(d, slices, who);
    expect(y.months.at(-1)).toEqual({ month: '2026-12-01', in: 180001, out: 22991, left: 157010 });
    // Diciembre de 2025 quedaría fuera de los doce meses: el primero es enero.
    expect(y.months[0].month).toBe('2026-01-01');
    expect(y.closed).toBe(11);
    expect(y.average).toBe(177001);
  });
  it('los fijos al mes suman lo suyo y su parte del grupo', () => {
    const rows = fixedRows(d, slices, who);
    expect(rows.map((r) => [r.title, r.monthly])).toEqual([
      ['Nómina', 180001],
      ['Luz', 3501],
      ['Gimnasio', 3000],
      ['Seguro', 833],
    ]);
    expect(monthlyCents(1200, 'semana')).toBe(5200);
  });
});

describe('la cifra que manda', () => {
  const lead = (entra: number, out: number, aside: number) =>
    leadOf({ in: entra, spent: out, coming: 0, out, aside, left: entra - out - aside, waiting: 0 });
  it('si sale más de lo que entra, dice lo mismo que las barras, aunque haya algo apartado', () =>
    expect(lead(196000, 210732, 27500)).toEqual({ kind: 'over', cents: 14732 }));
  it('si solo no cabe lo apartado, no lo llama gasto', () =>
    expect(lead(1000, 900, 150)).toEqual({ kind: 'aside', cents: 50 }));
  it('lo que queda descuenta lo apartado', () => expect(lead(1000, 700, 100)).toEqual({ kind: 'left', cents: 200 }));
  it('«entra lo mismo que sale» solo si es verdad', () => {
    expect(lead(1000, 1000, 0).kind).toBe('even');
    expect(lead(1000, 900, 100)).toEqual({ kind: 'left', cents: 0 });
    expect(lead(1000, 1100, -100)).toEqual({ kind: 'left', cents: 0 });
  });
});

describe('ritmo', () => {
  it('al día, hacia abajo y con hoy dentro', () => {
    expect(perDay(1401, who.month, today)).toBe(100);
    expect(perDay(1401, '2026-11-01', today)).toBeNull();
    expect(perDay(-5, who.month, today)).toBeNull();
    expect(perDay(700, who.month, '2026-12-31')).toBe(700);
  });
  it('para una meta, hacia arriba, para no quedarse corta', () => {
    const goal = { target_cents: 100000, saved_cents: 0, by_date: '2027-02-10' };
    expect(pace(goal, today)).toBe(33334);
    expect(pace({ ...goal, by_date: '2026-12-01' }, today)).toBeNull();
    expect(pace({ ...goal, saved_cents: 100000 }, today)).toBeNull();
  });
});

describe('para el calendario', () => {
  it('trae lo propio con su enlace, y no lo que esa vez no hubo', () => {
    const d = data({
      fixed: [fixed('luz')],
      entries: [
        entry('a'),
        entry('b', { amount_cents: 0, fixed_id: 'luz', fixed_on: '2027-01-05', on_date: '2027-01-05' }),
      ],
      goals: [
        {
          id: 'm',
          name: 'Viaje',
          target_cents: 5,
          currency: 'EUR',
          by_date: '2027-01-09',
          archived: false,
          saved_cents: 0,
        },
        {
          id: 'n',
          name: 'Quitada',
          target_cents: 5,
          currency: 'EUR',
          by_date: '2027-01-09',
          archived: true,
          saved_cents: 0,
        },
      ],
    });
    expect(personalDays(d, '2026-12-05', '2027-01-31', today).map((x) => [x.key, x.done, x.href])).toEqual([
      ['personal:fijo:luz:2026-12-05', true, '/finanzas/apunte?fijo=luz&dia=2026-12-05'],
      ['personal:apunte:a', true, '/finanzas/apunte?id=a'],
      ['personal:meta:m', false, '/finanzas?ver=metas'],
    ]);
  });
});
