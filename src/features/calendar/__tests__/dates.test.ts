import { addDays, isDay, rangeOf, shift, weekStart } from '../dates';

describe('las fechas del calendario', () => {
  it('la semana va de lunes a domingo, también a caballo de dos años', () => {
    expect(rangeOf('semana', '2027-01-01')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(weekStart('2027-01-03')).toBe('2026-12-28');
    expect(weekStart('2026-12-28')).toBe('2026-12-28');
  });
  it('el mes y el año abarcan sus dos extremos, con febrero bisiesto', () => {
    expect(rangeOf('mes', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(rangeOf('ano', '2026-07-04')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });
  it('del 31 se pasa al último día del mes corto y no se salta ninguno', () => {
    expect(shift('mes', '2027-01-31', 1)).toBe('2027-02-28');
    expect(shift('mes', '2027-01-31', -1)).toBe('2026-12-31');
    expect(shift('ano', '2028-02-29', -1)).toBe('2027-02-28');
    expect(shift('semana', '2026-12-30', 1)).toBe('2027-01-06');
  });
  it('el cambio de hora no repite ni pierde un día', () => {
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
  });
  it('de una dirección solo vale un día que exista', () => {
    expect(isDay('2026-12-29')).toBe(true);
    for (const bad of [
      '2026-02-30',
      '2026-13-01',
      '1999-01-01',
      '29/12/2026',
      '',
      undefined,
      ['2026-12-29'],
      '2026-12-29x',
    ])
      expect(isDay(bad)).toBe(false);
  });
});
