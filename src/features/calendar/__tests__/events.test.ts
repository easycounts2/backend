import type { Expense, RecurringExpense, Settlement } from '@/features/expenses/types';
import type { Group, GroupKind } from '@/features/groups/types';
import { inPeriod, totals } from '@/features/home/month';
import type { PersonalDay } from '@/features/personal/calendar';

import { rangeOf } from '../dates';
import { applyFilters, dayMarks, eventsIn, NO_FILTERS, readFilters, type Source, sums, yearSums } from '../events';

const TODAY = '2026-12-18';
const DEC = rangeOf('mes', TODAY);
const member = (id: string, user: string | null, name: string) => ({
  id,
  group_id: 'g',
  user_id: user,
  display_name: name,
  role: 'member' as const,
  joined_at: '',
  left_at: null,
});
const group = (id: string, kind: GroupKind = 'viaje', p: Partial<Group> = {}): Group =>
  ({
    id,
    name: id,
    kind,
    currency: 'EUR',
    archived_at: null,
    members: [
      member(`${id}-yo`, 'u-yo', 'Eva'),
      member(`${id}-alex`, 'u-alex', 'Alex'),
      member(`${id}-iris`, null, 'Iris'),
    ],
    ...p,
  }) as Group;
const expense = (g: string, id: string, p: Partial<Expense> = {}): Expense =>
  ({
    id,
    group_id: g,
    description: id,
    status: 'accepted',
    amount_cents: 1001,
    spent_at: '2026-12-05',
    decide_by: null,
    doc_due: null,
    receipt_path: null,
    created_by: 'u-alex',
    payers: [{ member_id: `${g}-alex`, amount_cents: 1001 }],
    shares: [
      { member_id: `${g}-yo`, amount_cents: 334 },
      { member_id: `${g}-alex`, amount_cents: 667 },
    ],
    approvals: [],
    ...p,
  }) as unknown as Expense;
const waiting = (g: string, who: string, p: Partial<Expense> = {}): Partial<Expense> => ({
  status: 'pending',
  approvals: [{ member_id: `${g}-${who}`, decision: null, reason: null, decided_at: null, by_silence: false }],
  ...p,
});
const pay = (g: string, id: string, from: string, to: string, p: Partial<Settlement> = {}): Settlement =>
  ({
    id,
    group_id: g,
    from_member: `${g}-${from}`,
    to_member: `${g}-${to}`,
    amount_cents: 500,
    settled_on: '2026-12-10',
    voided_at: null,
    confirmed_at: null,
    ...p,
  }) as Settlement;
const rule = (g: string, p: Partial<RecurringExpense> = {}): RecurringExpense =>
  ({
    id: `${g}-luz`,
    group_id: g,
    description: 'Luz',
    amount_cents: 7450,
    payer_member: `${g}-yo`,
    members: [`${g}-yo`, `${g}-alex`, `${g}-iris`],
    frequency: 'monthly',
    anchor_on: '2026-10-31',
    next_on: '2026-12-31',
    active: true,
    ...p,
  }) as RecurringExpense;
const src = (g: Group, p: Partial<Source> = {}): Source => ({
  group: g,
  expenses: [],
  settlements: [],
  rules: [],
  ...p,
});
const all = (sources: Source[], range = DEC, user: string | null = 'u-yo') => eventsIn(sources, user, range, TODAY);

describe('el calendario de todos los grupos', () => {
  it('junta los grupos por fecha y deja fuera lo de otro mes', () => {
    const out = all([
      src(group('a'), { expenses: [expense('a', 'cena', { spent_at: '2026-12-31' })] }),
      src(group('b'), {
        expenses: [expense('b', 'taxi', { spent_at: '2026-12-01' }), expense('b', 'fuera', { spent_at: '2027-01-01' })],
      }),
    ]);
    expect(out.map((e) => e.title)).toEqual(['taxi', 'cena']);
  });

  it('solo suma lo aceptado: ni lo pendiente, ni la disputa, ni lo rechazado, ni un recibo por llegar', () => {
    const out = all([
      src(group('a'), {
        expenses: [
          expense('a', 'si'),
          expense('a', 'espera', waiting('a', 'yo')),
          expense('a', 'disputa', { status: 'disputed' }),
          expense('a', 'no', { status: 'rejected' }),
        ],
        settlements: [pay('a', 's', 'yo', 'alex')],
        rules: [rule('a')],
      }),
    ]);
    expect(out.some((e) => e.title === 'no')).toBe(false);
    // 74,50 entre tres: el céntimo que sobra va a la primera persona, como en el servidor.
    expect(sums(out)).toEqual([{ currency: 'EUR', mine: 334, total: 1001, coming: 2484 }]);
  });

  it('dice lo mismo que la portada del grupo para el mismo mes', () => {
    const expenses = [
      expense('a', '1'),
      expense('a', '2', { amount_cents: 700 }),
      expense('a', '3', waiting('a', 'yo')),
    ];
    const cover = totals(inPeriod(expenses, DEC.from), 'a-yo');
    expect(sums(all([src(group('a'), { expenses })]))[0]).toMatchObject({ mine: cover.mine, total: cover.total });
  });

  it('no mezcla divisas', () => {
    const out = all([
      src(group('a'), { expenses: [expense('a', '1'), expense('a', '2')] }),
      src(group('b', 'viaje', { currency: 'USD' }), { expenses: [expense('b', '3')] }),
    ]);
    expect(sums(out).map((s) => [s.currency, s.mine])).toEqual([
      ['EUR', 668],
      ['USD', 334],
    ]);
  });

  it('el plazo sale el día que vence aquí, y el gasto en el suyo sin repetirse en «decidir»', () => {
    const out = all([
      src(group('a'), { expenses: [expense('a', 'x', waiting('a', 'yo', { decide_by: '2026-12-20T10:00:00Z' }))] }),
    ]);
    expect(out.map((e) => [e.type, e.date, e.todo])).toEqual([
      ['expense', '2026-12-05', true],
      ['deadline', '2026-12-20', true],
    ]);
    expect(applyFilters(out, { groups: [], kinds: ['decidir'] }).map((e) => e.type)).toEqual(['deadline']);
    expect(applyFilters(out, { groups: [], kinds: ['gastos'] }).map((e) => e.type)).toEqual(['expense']);
  });

  it('sin plazo, lo que espera tu decisión también sale en «decidir»; lo que espera a otra persona, no', () => {
    const out = all([
      src(group('a'), {
        expenses: [expense('a', 'mia', waiting('a', 'yo')), expense('a', 'suya', waiting('a', 'alex'))],
      }),
    ]);
    expect(applyFilters(out, { groups: [], kinds: ['decidir'] }).map((e) => e.title)).toEqual(['mia']);
  });

  it('pide el recibo que falta solo a quien apuntó el gasto', () => {
    const e = { doc_due: '2026-12-21T10:00:00Z' };
    const docs = (p: Partial<Expense>) =>
      all([src(group('a'), { expenses: [expense('a', 'x', { ...e, ...p })] })]).filter((x) => x.type === 'document')
        .length;
    expect(docs({ created_by: 'u-yo' })).toBe(1);
    expect(docs({ created_by: 'u-yo', receipt_path: 'a/b.jpg' })).toBe(0);
    expect(docs({ created_by: 'u-alex' })).toBe(0);
  });

  it('un pago entre otras dos personas no aparece; uno que me han hecho espera mi confirmación', () => {
    const out = all([
      src(group('a'), {
        settlements: [
          pay('a', 'ajeno', 'alex', 'iris'),
          pay('a', 'anulado', 'yo', 'alex', { voided_at: 'x' }),
          pay('a', 'cobro', 'alex', 'yo'),
          pay('a', 'mio', 'yo', 'alex'),
          pay('a', 'visto', 'alex', 'yo', { confirmed_at: 'x' }),
        ],
      }),
    ]);
    expect(out.map((e) => [e.key, e.todo])).toEqual([
      ['s:cobro', true],
      ['s:mio', false],
      ['s:visto', false],
    ]);
  });

  it('un recibo ya apuntado no se repite como previsto', () => {
    const out = all([
      src(group('a'), {
        expenses: [expense('a', 'Luz', { recurring_id: 'a-luz', spent_at: '2026-12-31' })],
        rules: [rule('a', { next_on: '2027-01-31' })],
      }),
    ]);
    expect(out.map((e) => e.type)).toEqual(['expense']);
    expect(out[0].kinds).toEqual(['recibos']);
  });

  it('en el año salen todas las veces de un recibo, y el del 31 cae en los meses cortos', () => {
    const out = all([src(group('a'), { rules: [rule('a')] })], rangeOf('ano', '2027-06-01'));
    expect(out).toHaveLength(12);
    expect(out[1].date).toBe('2027-02-28');
  });

  it('el repaso solo donde lo hay, y nunca en un mes pasado', () => {
    const both = [src(group('casa', 'pareja')), src(group('a'))];
    expect(all(both).map((e) => [e.type, e.date, e.groupId])).toEqual([['review', '2026-12-31', 'casa']]);
    expect(all(both, rangeOf('mes', '2026-11-10'))).toEqual([]);
  });

  it('un grupo archivado conserva sus gastos y ya no pide nada', () => {
    const g = group('a', 'pareja', { archived_at: '2026-12-15T10:00:00Z' });
    const out = all([
      src(g, {
        expenses: [expense('a', 'x', waiting('a', 'yo', { decide_by: '2026-12-20T10:00:00Z' }))],
        settlements: [pay('a', 's', 'alex', 'yo')],
        rules: [rule('a')],
      }),
    ]);
    expect(out.map((e) => [e.type, e.todo])).toEqual([
      ['expense', false],
      ['payment', false],
    ]);
  });

  it('quien no está en el grupo no ve nada, aunque le lleguen los datos', () => {
    const s = [
      src(group('a'), {
        expenses: [expense('a', 'x')],
        settlements: [pay('a', 's', 'yo', 'alex')],
        rules: [rule('a')],
      }),
    ];
    expect(all(s, DEC, 'u-ajeno')).toEqual([]);
    expect(all(s, DEC, null)).toEqual([]);
  });
});

describe('los filtros', () => {
  const out = all([
    src(group('a'), { expenses: [expense('a', 'cena')], settlements: [pay('a', 's', 'yo', 'alex')] }),
    src(group('b'), { expenses: [expense('b', 'taxi')], rules: [rule('b')] }),
  ]);
  const keys = (groups: string[], kinds: Parameters<typeof applyFilters>[1]['kinds']) =>
    applyFilters(out, { groups, kinds }).map((e) => e.key);
  it('sin elegir nada se ve todo', () => expect(applyFilters(out, NO_FILTERS)).toEqual(out));
  it('grupos y tipos se cruzan', () => {
    expect(keys(['a'], [])).toEqual(['g:cena', 's:s']);
    expect(keys([], ['gastos'])).toEqual(['g:cena', 'g:taxi']);
    expect(keys(['b'], ['pagos'])).toEqual([]);
    expect(keys(['a', 'b'], ['pagos', 'recibos'])).toEqual(['s:s', 'r:b-luz:2026-12-31']);
  });
  it('cada cosa cae en algún filtro: elegirlos todos es verlo todo', () =>
    expect(applyFilters(out, { groups: ['a', 'b'], kinds: ['gastos', 'recibos', 'pagos', 'decidir'] })).toEqual(out));
  it('en la dirección, lo desconocido se ignora', () => {
    expect(readFilters('a,zz,a', 'gastos,hack', ['a', 'b'])).toEqual({ groups: ['a'], kinds: ['gastos'] });
    expect(readFilters(undefined, ['x'], ['a'])).toEqual(NO_FILTERS);
  });
});

describe('lo que se dibuja en cada día', () => {
  it('las barras son tu parte sobre el total; lo que espera no las mueve', () => {
    const marks = dayMarks(
      all([
        src(group('a'), {
          expenses: [expense('a', '1'), expense('a', '2', waiting('a', 'yo', { amount_cents: 99999 }))],
        }),
      ]),
    );
    expect(marks.get('2026-12-05')).toEqual({ part: 334 / 1001, coming: false, todo: true, count: 2 });
  });
  it('un día solo con un pago no enseña barras de gasto', () => {
    expect(dayMarks(all([src(group('a'), { settlements: [pay('a', 's', 'yo', 'alex')] })])).get('2026-12-10')).toEqual({
      part: null,
      coming: false,
      todo: false,
      count: 1,
    });
  });
  it('un recibo por llegar se distingue de lo que ya cuenta', () =>
    expect(dayMarks(all([src(group('a'), { rules: [rule('a')] })])).get('2026-12-31')?.coming).toBe(true));
});

describe('el año', () => {
  it('doce meses que suman lo mismo que el año, sin juntar lo previsto con lo aceptado', () => {
    const range = rangeOf('ano', TODAY);
    const out = all(
      [
        src(group('a'), {
          expenses: [expense('a', '1'), expense('a', '2', { spent_at: '2026-03-01' })],
          rules: [rule('a')],
        }),
      ],
      range,
    );
    const year = yearSums(out, '2026', 'EUR');
    expect(year).toHaveLength(12);
    expect(year.reduce((n, m) => n + m.mine, 0)).toBe(sums(out)[0].mine);
    expect(year[11]).toEqual({ month: '2026-12-01', mine: 334, rest: 667, coming: false, todo: false });
  });
  it('un mes que solo tiene recibos por llegar se dice como previsto', () => {
    const out = all([src(group('a'), { rules: [rule('a')] })], rangeOf('ano', '2027-01-01'));
    expect(yearSums(out, '2027', 'EUR')[0]).toEqual({
      month: '2027-01-01',
      mine: 2484,
      rest: 4966,
      coming: true,
      todo: false,
    });
  });
});

describe('lo personal', () => {
  const day = (p: Partial<PersonalDay>): PersonalDay => ({
    key: 'k',
    date: '2026-12-05',
    title: 'Gimnasio',
    cents: 3000,
    currency: 'EUR',
    kind: 'gasto',
    done: true,
    href: '/finanzas',
    ...p,
  });
  const out = eventsIn([src(group('a'), { expenses: [expense('a', 'cena')] })], 'u-yo', DEC, TODAY, [
    day({}),
    day({ key: 'n', kind: 'ingreso', cents: 150000 }),
    day({ key: 'm', kind: 'meta' }),
    day({ key: 'f', done: false, date: '2026-12-20' }),
    day({ key: 'z', date: '2027-01-01' }),
  ]);
  it('un gasto suma entero; un ingreso o una meta no son gasto; lo que falta va aparte', () =>
    expect(sums(out)).toEqual([{ currency: 'EUR', mine: 3334, total: 4001, coming: 3000 }]));
  it('se quita al mirar un grupo y se ve solo al elegirlo', () => {
    expect(applyFilters(out, { groups: ['a'], kinds: [] }).map((e) => e.title)).toEqual(['cena']);
    expect(applyFilters(out, { groups: ['personal'], kinds: [] })).toHaveLength(4);
    expect(applyFilters(out, { groups: ['personal'], kinds: ['ingresos'] })).toHaveLength(1);
  });
});
