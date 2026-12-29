import { balanceMark, groupMarkState } from '../groupState';

describe('groupMarkState', () => {
  it('sin gastos: el logo quieto', () => {
    expect(groupMarkState([], [])).toEqual({ apart: 0, shift: 0, square: true, pending: 0 });
  });
  it('al día y todo aceptado', () => {
    const s = groupMarkState([{ net_cents: 0 }, { net_cents: 0 }], [{ amount_cents: 9000, status: 'accepted' }]);
    expect(s).toEqual({ apart: 0, shift: 0, square: true, pending: 0 });
  });
  it('90 € a medias sin liquidar: desalineado, no separado', () => {
    const s = groupMarkState([{ net_cents: 4500 }, { net_cents: -4500 }], [{ amount_cents: 9000, status: 'accepted' }]);
    expect(s.apart).toBe(0);
    expect(s.shift).toBeCloseTo(Math.sqrt(0.5), 6);
    expect(s.square).toBe(false);
  });
  it('pendientes separan; rechazados y borrados no cuentan', () => {
    const s = groupMarkState(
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

describe('balanceMark: el símbolo de la lista dice cómo estás tú', () => {
  const colors = { balanceTop: 'cielo', balanceLow: 'azul', owe: 'amarillo' };
  it('a cero: el logo, sin colores ni barras corridas', () => {
    expect(balanceMark(0, colors)).toEqual({ apart: 0, shift: 0 });
  });
  it('te deben: solo la de arriba, corrida, y las dos en azul', () => {
    const m = balanceMark(1, colors);
    expect(m).toMatchObject({ apart: 0, bar: 'cielo', low: 'azul' });
    expect(m.shift).toBeGreaterThan(0);
  });
  it('debes: solo la de abajo, corrida y en amarillo', () => {
    const m = balanceMark(-1, colors);
    expect(m).toMatchObject({ shift: 0, bar: 'cielo', low: 'amarillo' });
    expect(m.apart).toBeGreaterThan(0);
  });
});
