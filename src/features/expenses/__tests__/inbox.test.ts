import { paymentsToConfirm } from '../api';

const groups = new Map([
  ['g1', { name: 'Piso', currency: 'EUR', myMemberId: 'bruno' }],
  ['g2', { name: 'Viaje', currency: 'USD', myMemberId: 'bruno2' }],
]);
const row = {
  id: 's1',
  group_id: 'g1',
  from_member: 'ana',
  to_member: 'bruno',
  amount_cents: 2675,
  settled_on: '2026-12-22',
  confirmed_at: null,
  voided_at: null,
};

describe('pagos por confirmar en Actividad', () => {
  it('avisa a quien cobra de un pago sin confirmar, con el importe exacto', () => {
    expect(paymentsToConfirm([row], groups)).toEqual([
      expect.objectContaining({ kind: 'payment', id: 's1', fromMember: 'ana', amountCents: 2675, currency: 'EUR' }),
    ]);
  });

  it('no avisa si ya está confirmado, anulado, es de otra persona o de otro grupo', () => {
    expect(
      paymentsToConfirm(
        [
          { ...row, confirmed_at: '2026-12-22T10:00:00Z' },
          { ...row, voided_at: '2026-12-22T10:00:00Z' },
          { ...row, to_member: 'carla' },
          { ...row, group_id: 'g3' },
        ],
        groups,
      ),
    ).toEqual([]);
  });
});
