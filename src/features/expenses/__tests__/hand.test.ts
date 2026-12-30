import { computeDraft, type ExpenseDraft } from '../draft';
import { freshSplit, typeAmount, typeShare } from '../hand';
import { splitMath } from '../splitMath';

const ids = ['ana', 'bruno', 'carla'];
const base = (patch: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  description: 'Cena',
  amount: '84,20',
  category: null,
  payerId: 'ana',
  kind: 'equal',
  participants: ids,
  values: {},
  ...patch,
});
const type = (d: ExpenseDraft, id: string, text: string) => ({ ...d, ...typeShare(d, id, text) });
const total = (d: ExpenseDraft) => {
  const r = computeDraft(d);
  expect(r.error).toBeNull();
  return Object.values(r.split!).reduce((a, b) => a + b, 0);
};

describe('escribir la parte de una persona ajusta las demás', () => {
  it('importe fijo: lo que falta va a partes iguales a quien no se ha tocado', () => {
    const d = type(base(freshSplit('exact', ids, { total: 8420 })), 'ana', '40');
    expect(d.values).toEqual({ ana: '40', bruno: '22,10', carla: '22,10' });
    expect(total(d)).toBe(8420);
  });

  it('lo escrito a mano no se mueve al escribir otra', () => {
    let d = type(base(freshSplit('exact', ids, { total: 8420 })), 'ana', '40');
    d = type(d, 'bruno', '30');
    expect(d.values).toEqual({ ana: '40', bruno: '30', carla: '14,20' });
  });

  it('con todas escritas cede la más antigua, y sigue cuadrando', () => {
    let d = base(freshSplit('percent', ids));
    for (const [id, v] of [
      ['ana', '50'],
      ['bruno', '30'],
      ['carla', '10'],
    ])
      d = type(d, id, v);
    expect(d.values).toEqual({ ana: '60', bruno: '30', carla: '10' });
  });

  it('de camino a «65» no se pierde la proporción de las demás', () => {
    let d = base({ kind: 'percent', values: { ana: '70', bruno: '20', carla: '10' } });
    for (const v of ['', '1', '10', '100', '', '4', '40']) d = type(d, 'ana', v);
    expect(d.values).toEqual({ ana: '40', bruno: '40', carla: '20' });
  });

  it('entre dos, uno es lo que deja el otro', () => {
    const two = base({ ...freshSplit('percent', ['ana', 'bruno']) });
    expect(type(type(two, 'ana', '65'), 'bruno', '35').values).toEqual({ ana: '65', bruno: '35' });
    expect(type(type(two, 'ana', '65'), 'bruno', '40').values).toEqual({ ana: '60', bruno: '40' });
  });

  it('pasarse del total no inventa negativos: lo dice', () => {
    const d = type(base(freshSplit('exact', ids, { total: 8420 })), 'ana', '90');
    expect(d.values).toEqual({ ana: '90', bruno: '0,00', carla: '0,00' });
    expect(computeDraft(d).error).toContain('5,80');
  });

  it('a medio escribir no mueve nada', () => {
    const d = base(freshSplit('percent', ids));
    expect(type(d, 'ana', 'x').values).toEqual({ ...d.values, ana: 'x' });
  });

  it('suma siempre el total exacto, con cualquier importe y orden', () => {
    for (let n = 0; n < 400; n++) {
      const cents = 1 + ((n * 7919) % 99_999_999);
      const amount = `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
      for (const kind of ['exact', 'percent'] as const) {
        let d = base({ amount, ...freshSplit(kind, ids, { total: cents }) });
        d = type(d, ids[n % 3], kind === 'percent' ? String(n % 100) : String(Math.floor(cents / 300)));
        expect(total(d)).toBe(cents);
      }
    }
  });
});

describe('cambiar el importe', () => {
  it('los importes que propuso la app lo siguen, y lo escrito a mano se queda', () => {
    const d = type(base(freshSplit('exact', ids, { total: 8420 })), 'ana', '40');
    expect(typeAmount(d, '100').values).toEqual({ ana: '40', bruno: '30,00', carla: '30,00' });
  });

  it('los de un gasto ya guardado no se tocan solos', () => {
    const saved = base({ kind: 'exact', values: { ana: '50', bruno: '30', carla: '4,20' } });
    expect(typeAmount(saved, '100')).toEqual({ amount: '100' });
  });

  it('elegir importe fijo antes de escribir el total también cuadra', () => {
    const d = base({ amount: '', ...freshSplit('exact', ids) });
    expect(total({ ...d, ...typeAmount(d, '10') })).toBe(1000);
  });
});

describe('la cuenta, a la vista', () => {
  it('dice cuánto sale y quién pone el céntimo', () => {
    expect(splitMath(computeDraft(base()))).toEqual({ each: 2806, people: 3, extra: ['ana', 'bruno'] });
    expect(splitMath(computeDraft(base({ amount: '90' })))).toEqual({ each: 3000, people: 3, extra: [] });
  });
  it('por porcentaje, solo el redondeo', () => {
    const d = base({ amount: '10,01', kind: 'percent', values: { ana: '50', bruno: '30', carla: '20' } });
    const r = computeDraft(d);
    expect(splitMath(r)).toEqual({
      each: null,
      people: 3,
      extra: ids.filter((id) => r.split![id] * 10 > { ana: 5005, bruno: 3003, carla: 2002 }[id]!),
    });
  });
  it('con importes escritos a mano o sin cuadrar no hay cuenta', () => {
    expect(splitMath(computeDraft(base({ kind: 'exact', values: { ana: '84,20' } })))).toBeNull();
    expect(splitMath(computeDraft(base({ amount: '' })))).toBeNull();
  });
});
