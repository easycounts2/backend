import type { BalanceRow, Expense, RecurringExpense } from '@/features/expenses/types';
import type { Group, GroupKind } from '@/features/groups/types';
import { formatCents } from '@/domain';

import { moneyView, type Slice } from '../money';
import { templateOf } from '../template';
import type { Receipt } from '../month';
import { closing, dayWords, headline, receiptsHead, whole } from '../words';

const show = (c: number) => formatCents(c).replace(/\s/g, ' ');
const row = (member_id: string, net_cents: number): BalanceRow => ({
  member_id,
  net_cents,
  paid_cents: 0,
  owed_cents: 0,
  settled_cents: 0,
});
const nameOf = (id: string) => ({ a: 'Ana', b: 'Bruno', c: 'Carla' })[id] ?? '?';
const say = (kind: GroupKind, rows: BalanceRow[], open = false) => closing(kind, rows, 'a', nameOf, show, open);

describe('las palabras de la portada', () => {
  it('quita los ceros y nunca redondea', () => {
    expect(whole('1.404,00 €')).toBe('1.404 €');
    expect(whole('1.404,50 €')).toBe('1.404,50 €');
    expect(whole('€1,404.00')).toBe('€1,404');
    expect(whole('¥1,000')).toBe('¥1,000');
  });
  it('las fechas cercanas llevan el día de la semana', () => {
    const today = '2026-12-18';
    expect(dayWords(today, today)).toBe('Hoy');
    expect(dayWords('2026-12-17', today)).toBe('Ayer');
    expect(dayWords('2026-12-22', today)).toBe('Martes 22');
    expect(dayWords('2027-01-04', today)).toBe('4 ene');
    expect(dayWords('2025-01-04', today)).toBe('4 ene 2025');
  });
  it('sin gastos aceptados no hay cifra', () => {
    expect(headline('pareja', { total: 0, count: 0 }, show, null, false)).toBe('Este mes aún no cuenta ningún gasto');
    expect(headline('pareja', { total: 140400, count: 5 }, show, null, false)).toBe('Lleváis 1.404 € juntos este mes');
    expect(headline('pareja', { total: 140400, count: 5 }, show, '2026-11-01', false)).toBe(
      'En noviembre fueron 1.404 €',
    );
  });
  it('«al día» solo si nadie debe nada y no queda nada por decidir', () => {
    const even = [row('a', 0), row('b', 0)];
    expect(say('pareja', even)).toBe('Estáis al día.');
    expect(say('pareja', even, true)).not.toMatch(/al día/);
    expect(say('piso', [row('a', 0), row('b', 500), row('c', -500)])).not.toMatch(/al día/);
    expect(say('pareja', [])).toBeNull();
  });
  it('dice quién pasaría cuánto; entre dos casas, solo el saldo', () => {
    const owed = [row('a', 18580), row('b', -18580)];
    expect(say('pareja', owed)).toBe('Si cerraseis hoy, Bruno te pasaría 185,80 €.');
    expect(say('pareja', [row('a', -100), row('b', 100)])).toBe('Si cerraseis hoy, le pasarías 1,00 € a Bruno.');
    expect(say('coparentalidad', owed)).toBe('Con lo aceptado, el saldo es de 185,80 € a tu favor.');
  });
});

describe('el titular de los recibos', () => {
  const r = (payer: string, cents: number) => ({ payer, cents }) as Receipt;
  const p = { me: 'a', month: '2026-12-01', current: '2026-12-01', only: 'Bruno', any: true };
  it('las dos partes suman justo el total', () =>
    expect(receiptsHead([r('a', 3901), r('b', 2800)], p, show)).toEqual({
      head: 'Quedan 2 recibos este mes',
      intro: 'Son 67,01 €: 39,01 € te tocan a ti y 28,00 € a Bruno.',
    }));
  it('sin ninguno, dice cómo empezar solo si nunca hubo', () => {
    expect(receiptsHead([], p, show)).toEqual({ head: 'No quedan recibos este mes', intro: null });
    expect(receiptsHead([], { ...p, any: false }, show).intro).toMatch(/^Añade el alquiler/);
  });
  it('otro mes se dice por su nombre', () =>
    expect(receiptsHead([r('b', 100)], { ...p, month: '2027-01-01' }, show)).toEqual({
      head: '1 recibo en enero',
      intro: 'Son 1,00 € y le tocan a Bruno.',
    }));
});

describe('lo que cambia según el tipo de grupo', () => {
  it('coparentalidad no lleva metas ni repaso, y no se acepta de golpe', () => {
    const { more, cards, acceptAll } = templateOf('coparentalidad');
    expect([...more, ...cards].filter((x) => ['goals', 'goal', 'review'].includes(x))).toEqual([]);
    expect(acceptAll).toBe(false);
  });
  it('un tipo que no conoce usa la general', () => expect(templateOf('club' as GroupKind)).toBe(templateOf('otro')));
});

describe('mi dinero', () => {
  const slice = (id: string, currency: string, cents: number): Slice => ({
    group: {
      id,
      name: id,
      currency,
      members: [
        { id: `${id}-a`, user_id: 'u1', display_name: 'Ana', role: 'owner', left_at: null },
        { id: `${id}-b`, user_id: 'u2', display_name: 'Bruno', role: 'member', left_at: null },
      ],
    } as unknown as Group,
    expenses: [
      {
        status: 'accepted',
        spent_at: '2026-12-05',
        amount_cents: cents,
        payers: [{ member_id: `${id}-a`, amount_cents: cents }],
        shares: [
          { member_id: `${id}-a`, amount_cents: cents / 2 },
          { member_id: `${id}-b`, amount_cents: cents / 2 },
        ],
      } as unknown as Expense,
    ],
    balances: [row(`${id}-a`, cents / 2), row(`${id}-b`, -cents / 2)],
    rules: ['a', 'b'].map(
      (who) =>
        ({
          id: `${id}-${who}`,
          description: `recibo ${who}`,
          amount_cents: 1000,
          payer_member: `${id}-${who}`,
          members: [`${id}-a`, `${id}-b`],
          frequency: 'monthly',
          anchor_on: '2026-12-22',
          next_on: '2026-12-22',
          active: true,
        }) as unknown as RecurringExpense,
    ),
  });
  const view = moneyView([slice('x', 'EUR', 1000), slice('y', 'EUR', 500), slice('z', 'USD', 800)], 'u1', '2026-12-01');
  it('suma por divisa, sin mezclar', () =>
    expect(view.totals).toEqual([
      { currency: 'EUR', mine: 750, paid: 1500 },
      { currency: 'USD', mine: 400, paid: 800 },
    ]));
  it('solo enseña los recibos que paga quien mira', () =>
    expect(view.coming.map((r) => r.name)).toEqual(['recibo a', 'recibo a', 'recibo a']));
});
