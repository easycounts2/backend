import { acceptAll, awaitingMe, myShare } from '../bulk';
import { findExpenses, monthsOf, NO_FILTER } from '../find';
import { recurringSplit, stoppedBy } from '../recurring';
import type { Expense, RecurringExpense } from '../types';
import type { Member } from '@/features/groups/types';

const expense = (o: Partial<Expense>): Expense =>
  ({
    id: 'e',
    description: 'Compra',
    note: null,
    category: 'supermercado',
    amount_cents: 2490,
    status: 'accepted',
    spent_at: '2026-12-10',
    version: 1,
    payers: [{ member_id: 'ana', amount_cents: 2490 }],
    shares: [
      { member_id: 'ana', amount_cents: 1245 },
      { member_id: 'bruno', amount_cents: 1245 },
    ],
    approvals: [],
    ...o,
  }) as Expense;

const all = [
  expense({ id: 'cafe', description: 'Café', category: 'restaurantes', amount_cents: 240 }),
  expense({ id: 'compra', spent_at: '2026-11-02' }),
  expense({
    id: 'dentista',
    description: 'Dentista',
    note: 'revisión de Leo',
    category: null,
    status: 'pending',
    amount_cents: 6000,
    shares: [{ member_id: 'bruno', amount_cents: 6000 }],
  }),
];
const ids = (f: Partial<typeof NO_FILTER>) => findExpenses(all, { ...NO_FILTER, ...f }).map((e) => e.id);

describe('buscar gastos', () => {
  it('sin filtros salen todos, del más reciente al más antiguo', () => {
    expect(ids({})).toEqual(['cafe', 'dentista', 'compra']);
    expect(monthsOf(all)).toEqual(['2026-12', '2026-11']);
  });

  it('no distingue mayúsculas ni tildes, y mira también la nota y la categoría', () => {
    expect(ids({ text: 'CAFE' })).toEqual(['cafe']);
    expect(ids({ text: 'revision leo' })).toEqual(['dentista']);
    expect(ids({ text: 'supermercado' })).toEqual(['compra']);
    expect(ids({ text: 'no está' })).toEqual([]);
  });

  it('un número busca el importe, con coma o con punto', () => {
    expect(ids({ text: '24,90' })).toEqual(['compra']);
    expect(ids({ text: '24.9' })).toEqual(['compra']);
    expect(ids({ text: '60' })).toEqual(['dentista']);
    // 2,40 € no es 24,90 €.
    expect(ids({ text: '24' })).toEqual(['compra']);
  });

  it('los filtros se suman; sin categoría cuenta como «Otros»', () => {
    expect(ids({ person: 'bruno', month: '2026-12' })).toEqual(['cafe', 'dentista']);
    expect(ids({ category: 'otros' })).toEqual(['dentista']);
    expect(ids({ status: 'pending', person: 'bruno' })).toEqual(['dentista']);
  });
});

describe('aceptar varios', () => {
  const waiting = [1, 2, 3, 4, 5].map((n) =>
    expense({
      id: `e${n}`,
      status: 'pending',
      approvals: [{ member_id: 'bruno', decision: null, reason: null, decided_at: null, by_silence: false }],
    }),
  );

  it('solo entra lo que espera a quien mira', () => {
    expect(awaitingMe([...waiting, ...all], 'bruno')).toHaveLength(5);
    expect(awaitingMe(waiting, 'ana')).toEqual([]);
    expect(myShare(waiting[0], 'bruno')).toBe(1245);
  });

  it('si uno falla, los demás siguen y se dice cuál', async () => {
    const r = await acceptAll(waiting, async (e) => {
      if (e.id === 'e2') throw new Error('cambió');
    });
    expect(r.accepted).toEqual(['e1', 'e3', 'e4', 'e5']);
    expect(r.failed.map((f) => f.id)).toEqual(['e2']);
  });

  it('tres fallos seguidos lo paran: es la conexión', async () => {
    const accept = jest.fn().mockRejectedValue(new Error('sin red'));
    await acceptAll(waiting, accept);
    expect(accept).toHaveBeenCalledTimes(3);
  });
});

describe('recurrentes', () => {
  const rule = { amount_cents: 10001, members: ['bruno', 'ana'], weights: [3000, 7000] };

  it('70/30 al céntimo, igual que en el servidor', () => {
    expect(recurringSplit(rule, new Set(['ana', 'bruno']))).toEqual({ ana: 7001, bruno: 3000 });
    expect(recurringSplit({ ...rule, weights: null }, new Set(['ana', 'bruno']))).toEqual({ ana: 5001, bruno: 5000 });
  });

  it('quien sale deja su parte a los demás, en proporción', () => {
    const three = { amount_cents: 10000, members: ['c', 'a', 'b'], weights: [5000, 3000, 2000] };
    expect(recurringSplit(three, new Set(['a', 'b']))).toEqual({ a: 6000, b: 4000 });
    expect(recurringSplit(three, new Set())).toEqual({});
  });

  it('distingue una pausa de una parada', () => {
    const r = { active: false, payer_member: 'ana', created_by: 'u-ana' } as RecurringExpense;
    const people = [
      { id: 'ana', user_id: 'u-ana', left_at: null },
      { id: 'leo', user_id: null, left_at: null },
    ] as Member[];
    expect(stoppedBy(r, people)).toBeNull();
    expect(stoppedBy({ ...r, active: true, payer_member: 'nadie' }, people)).toBeNull();
    expect(stoppedBy({ ...r, payer_member: 'nadie' }, people)).toBe('payer');
    // Quien la creó borró su cuenta: no vale cualquiera sin cuenta.
    expect(stoppedBy({ ...r, created_by: null }, people)).toBe('creator');
  });
});
