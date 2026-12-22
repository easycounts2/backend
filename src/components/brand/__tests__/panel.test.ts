import { panelField, panelState, panelVariant } from '../panel';

describe('panel de saldo', () => {
  it('solo celebra cuando hay gastos, ninguno pendiente y nadie debe nada', () => {
    expect(panelState({ expenses: 0, pending: 0, square: true })).toBe('empty');
    expect(panelState({ expenses: 3, pending: 1, square: true })).toBe('pending');
    expect(panelState({ expenses: 3, pending: 0, square: false })).toBe('open');
    expect(panelState({ expenses: 3, pending: 0, square: true })).toBe('square');
  });
  it('usa el código de color del kit: menta pendiente, pino por liquidar, albaricoque saldado', () => {
    expect((['empty', 'pending', 'open', 'square'] as const).map(panelField)).toEqual([
      'menta',
      'menta',
      'pino',
      'alba',
    ]);
  });
  it('encoge la cifra para que un importe largo quepa entero', () => {
    expect(panelVariant('12,80 €', 390)).toBe('hero');
    expect(panelVariant('1.247,50 €', 390)).toBe('display');
    expect(panelVariant('12.345.678,90 €', 320)).toBe('title');
  });
});
