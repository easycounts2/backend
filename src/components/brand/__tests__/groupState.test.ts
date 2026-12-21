import { groupCircleState } from '../groupState';

describe('groupCircleState', () => {
  it('sin gastos: el logo quieto', () => {
    expect(groupCircleState([], [])).toEqual({ apart: 0, shift: 0, square: true, pending: 0 });
  });
  it('al día y todo aceptado', () => {
    const s = groupCircleState([{ net_cents: 0 }, { net_cents: 0 }], [{ amount_cents: 9000, status: 'accepted' }]);
    expect(s).toEqual({ apart: 0, shift: 0, square: true, pending: 0 });
  });
  it('90 € a medias sin liquidar: desalineado, no separado', () => {
    const s = groupCircleState(
      [{ net_cents: 4500 }, { net_cents: -4500 }],
      [{ amount_cents: 9000, status: 'accepted' }],
    );
    expect(s.apart).toBe(0);
    expect(s.shift).toBeCloseTo(Math.sqrt(0.5), 6);
    expect(s.square).toBe(false);
  });
  it('pendientes separan; rechazados y borrados no cuentan', () => {
    const s = groupCircleState(
      [{ net_cents: 0 }],
      [
        { amount_cents: 1000, status: 'pending' },
        { amount_cents: 3000, status: 'accepted' },
        { amount_cents: 5000, status: 'rejected' },
        { amount_cents: 7000, status: 'accepted', deleted_at: '2026-12-01' },
      ],
    );
    expect(s.apart).toBeCloseTo(0.5, 6);
    expect(s.pending).toBe(1);
  });
});
