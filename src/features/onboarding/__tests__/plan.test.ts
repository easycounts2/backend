import { emptyAnswers, groupPreset, presetParams, readPreset } from '../plan';

describe('onboarding', () => {
  it('todo saltado: grupo genérico, reparto igual, empezar a mano', () => {
    expect(groupPreset(emptyAnswers)).toEqual({
      kind: 'otro',
      requiresApproval: false,
      split: 'equal',
      start: 'manual',
    });
  });

  it('coparentalidad: aprobación previa y porcentaje pactado por defecto', () => {
    const p = groupPreset({ who: 'coparentalidad', split: null, start: null });
    expect(p.requiresApproval).toBe(true);
    expect(p.split).toBe('percent');
  });

  it('piso: partes iguales', () => {
    expect(groupPreset({ who: 'piso', split: null, start: 'bank' })).toMatchObject({ split: 'equal', start: 'bank' });
  });

  it('lo elegido manda sobre la sugerencia', () => {
    expect(groupPreset({ who: 'coparentalidad', split: 'equal', start: null }).split).toBe('equal');
  });

  it('ida y vuelta por la ruta, ignorando valores inventados', () => {
    const p = groupPreset({ who: 'pareja', split: 'percent', start: 'manual' });
    expect(readPreset(presetParams(p))).toEqual({
      kind: 'pareja',
      split: 'percent',
      start: 'manual',
      requiresApproval: false,
    });
    expect(readPreset({ from: 'onboarding', kind: 'DROP TABLE', split: 'x' })).toEqual({
      kind: undefined,
      split: undefined,
      start: undefined,
      requiresApproval: false,
    });
    expect(readPreset({ kind: 'piso' })).toBeNull();
  });
});
