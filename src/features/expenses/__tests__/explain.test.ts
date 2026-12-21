import { explainBalance } from '../rules';
import type { Expense, Settlement } from '../types';

const exp = (
  id: string,
  status: Expense['status'],
  payers: [string, number][],
  shares: [string, number][],
): Expense => ({
  id,
  group_id: 'g',
  description: id,
  category: null,
  amount_cents: payers.reduce((a, [, v]) => a + v, 0),
  currency: 'EUR',
  split: 'equal',
  status,
  is_extraordinary: false,
  spent_at: '2026-12-20',
  note: null,
  version: 1,
  created_by: 'u',
  created_at: '2026-12-20',
  preapproval_id: null,
  receipt_path: null,
  payers: payers.map(([member_id, amount_cents]) => ({ member_id, amount_cents })),
  shares: shares.map(([member_id, amount_cents]) => ({ member_id, amount_cents })),
  approvals: [],
  messages: [],
  approval_mode: null,
  decide_by: null,
  doc_due: null,
  disputed_by: null,
});

const pay = (id: string, from: string, to: string, amount: number, voided = false): Settlement => ({
  id,
  group_id: 'g',
  from_member: from,
  to_member: to,
  amount_cents: amount,
  method: 'bizum',
  settled_on: '2026-12-21',
  note: null,
  created_by: 'u',
  created_at: '2026-12-21',
  voided_at: voided ? '2026-12-21' : null,
  void_reason: null,
  confirmed_at: null,
  confirmed_by: null,
});

describe('ver cómo se calcula el saldo', () => {
  const expenses = [
    exp(
      'compra',
      'accepted',
      [['ana', 8420]],
      [
        ['ana', 2807],
        ['bruno', 2807],
        ['carla', 2806],
      ],
    ),
    exp(
      'cena',
      'accepted',
      [['bruno', 9000]],
      [
        ['ana', 4500],
        ['bruno', 4500],
      ],
    ),
    exp('pendiente', 'pending', [['bruno', 1000]], [['ana', 1000]]),
    exp('rechazado', 'rejected', [['bruno', 500]], [['ana', 500]]),
  ];
  const settlements = [pay('p1', 'carla', 'ana', 2806), pay('p2', 'ana', 'bruno', 100, true)];

  it('solo cuentan gastos aceptados y pagos no anulados, y la suma es el saldo', () => {
    const ana = explainBalance(expenses, settlements, 'ana');
    // compra +5613, cena −4500, cobro de Carla −2806
    expect(ana.lines.map((l) => [l.id, l.effect])).toEqual([
      ['p1', -2806],
      ['compra', 5613],
      ['cena', -4500],
    ]);
    expect(ana.total).toBe(5613 - 4500 - 2806);
  });

  it('el grupo suma cero', () => {
    const total = ['ana', 'bruno', 'carla'].reduce((acc, m) => acc + explainBalance(expenses, settlements, m).total, 0);
    expect(total).toBe(0);
  });

  it('criterio 2: 90 € pagados por la otra persona al 50/50 son 45 € de deuda solo si está aceptado', () => {
    const pending = [
      exp(
        'x',
        'pending',
        [['bruno', 9000]],
        [
          ['ana', 4500],
          ['bruno', 4500],
        ],
      ),
    ];
    expect(explainBalance(pending, [], 'ana').total).toBe(0);
    const accepted = [
      exp(
        'x',
        'accepted',
        [['bruno', 9000]],
        [
          ['ana', 4500],
          ['bruno', 4500],
        ],
      ),
    ];
    expect(explainBalance(accepted, [], 'ana').total).toBe(-4500);
  });
});
