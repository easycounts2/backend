import type { BalanceRow, Expense, RecurringExpense } from '@/features/expenses/types';
import type { Group, GroupKind } from '@/features/groups/types';
import { formatCents } from '@/domain';

import { moneyView, type Slice } from '../money';
import { templateOf } from '../template';
import type { Receipt } from '../month';
import { fitFigure } from '../fit';
import { dayWords, headline, receiptsHead, standing, whole } from '../words';

const show = (c: number) => formatCents(c).replace(/\s/g, ' ');
const row = (member_id: string, net_cents: number): BalanceRow => ({
  member_id,
  net_cents,
  paid_cents: 0,
  owed_cents: 0,
  settled_cents: 0,
});
const nameOf = (id: string) => ({ a: 'Ana', b: 'Bruno', c: 'Carla' })[id] ?? '?';
const spend = (status = 'accepted') => ({ status }) as Expense;
const say = (kind: GroupKind, rows: BalanceRow[], list = [spend()], watching = false) =>
  standing(kind, rows, list, { id: 'a', watching }, nameOf);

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
    expect(headline('pareja', { total: 0, count: 0 }, show, false)).toBe('Este mes aún no cuenta ningún gasto');
    expect(headline('pareja', { total: 140400, count: 5 }, show, false)).toBe('Lleváis 1.404 € juntos este mes');
  });
  const even = [row('a', 0), row('b', 0)];
  const others = [row('a', 0), row('b', 500), row('c', -500)];
  it('«en paz» solo si nadie debe nada y no queda nada por decidir', () => {
    expect(say('pareja', even).say).toBe('Quedáis en paz');
    expect(say('coparentalidad', even).say).toBe('Estáis al día');
    expect(say('pareja', even, [spend(), spend('pending')]).say).toBe('De momento, en paz');
    expect(say('pareja', even, [spend('disputed')]).say).toBe('De momento, en paz');
    expect(say('piso', others)).toEqual({ say: 'Tú estás en paz', cents: null, hint: 'Falta 1 pago entre los demás.' });
  });
  it('sin gastos no afirma que estéis en paz, y quien solo mira no «está en paz»', () => {
    expect(say('pareja', even, []).say).toBe('Aún no hay cuentas');
    expect(say('pareja', even, [spend('rejected')]).say).toBe('Aún no hay cuentas');
    expect(say('piso', others, [spend()], true).say).toBe('Falta 1 pago');
  });
  it('dice quién debe a quién y cuánto; entre dos casas, solo el saldo', () => {
    const owed = [row('a', 18580), row('b', -18580)];
    const owing = [row('a', -100), row('b', 100)];
    expect(say('pareja', owed)).toEqual({ say: 'Bruno te debe', cents: 18580, hint: null });
    expect(say('pareja', owing)).toEqual({ say: 'Te toca pasarle a Bruno', cents: 100, hint: null });
    expect(say('piso', [row('a', 300), row('b', -100), row('c', -200)])).toMatchObject({
      say: 'Carla y Bruno te deben',
      cents: 300,
    });
    expect(say('piso', [row('a', -300), row('b', 100), row('c', 200)])).toMatchObject({
      say: 'Te toca pasar a Carla y Bruno',
    });
    expect(say('coparentalidad', owed).say).toBe('Saldo a tu favor');
    expect(say('coparentalidad', owing).say).toBe('Saldo a favor de Bruno');
  });
  it('la cifra protagonista cabe entera, también un millón en 320 px', () => {
    expect(fitFigure('45,00 €', 294)).toBe(56);
    expect(fitFigure('1.000.000,00 €', 224)).toBeLessThan(33);
    expect(fitFigure('1.000.000,00 €', 224)).toBeGreaterThanOrEqual(24);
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
    const { more, signals, acceptAll } = templateOf('coparentalidad');
    expect([...more, ...signals].filter((x) => ['goals', 'goal', 'review'].includes(x))).toEqual([]);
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
