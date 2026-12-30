import { cardBars } from '../CardMark';

const colors = { bar: 'noche', balanceTop: 'cielo', balanceLow: 'azul', owe: 'amarillo' };

describe('la «C» de cada tarjeta', () => {
  it('a cero, o sin saber la cuenta: las dos iguales y del color del logo', () => {
    const even = { top: { long: 1, color: 'noche' }, bottom: { long: 1, color: 'noche' } };
    expect(cardBars(0, 0, colors)).toEqual(even);
    expect(cardBars(5000, 5000, colors)).toEqual(even);
  });
  it('te deben: la de arriba es la larga, en dos azules', () => {
    const b = cardBars(9000, 4500, colors);
    expect(b).toEqual({ top: { long: 1, color: 'azul' }, bottom: { long: 0.5, color: 'cielo' } });
  });
  it('debes: la larga es la de abajo, y en amarillo', () => {
    const b = cardBars(1000, 4000, colors);
    expect(b).toEqual({ top: { long: 0.25, color: 'azul' }, bottom: { long: 1, color: 'amarillo' } });
  });
});
