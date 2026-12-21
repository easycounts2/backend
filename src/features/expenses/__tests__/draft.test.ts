import {
  computeDraft,
  defaultValues,
  evenPercents,
  ExpenseDraft,
  formatBasisPoints,
  myBalanceEffect,
  parsePercent,
} from '../draft';

const base: ExpenseDraft = {
  description: 'Compra',
  amount: '84,20',
  category: null,
  payerId: 'ana',
  kind: 'equal',
  participants: ['ana', 'bruno', 'carla'],
  values: {},
};

const sum = (o: Record<string, number> | null) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);

describe('computeDraft', () => {
  it('criterio 1: 84,20 € entre 3 suma exactamente 84,20 €', () => {
    const r = computeDraft(base);
    expect(r.error).toBeNull();
    expect(r.split).toEqual({ ana: 2807, bruno: 2807, carla: 2806 });
    expect(sum(r.split)).toBe(8420);
    expect(r.payers).toEqual([{ member_id: 'ana', amount_cents: 8420 }]);
    expect(r.shares.map((s) => s.amount_cents)).toEqual([2807, 2807, 2806]);
  });

  it('reparte entre las 3 personas, no "tú contra el resto"', () => {
    const r = computeDraft({ ...base, amount: '30', participants: ['ana', 'bruno', 'carla'] });
    expect(r.split).toEqual({ ana: 1000, bruno: 1000, carla: 1000 });
  });

  it('criterio 2: 90 € a medias son 45 € cada uno', () => {
    const r = computeDraft({
      ...base,
      amount: '90',
      payerId: 'bruno',
      participants: ['ana', 'bruno'],
      kind: 'percent',
      values: { ana: '50', bruno: '50' },
    });
    expect(r.split).toEqual({ ana: 4500, bruno: 4500 });
  });

  it('por porcentaje recalcula y avisa de lo que falta o sobra', () => {
    const ok = computeDraft({
      ...base,
      amount: '100',
      kind: 'percent',
      values: { ana: '60', bruno: '30', carla: '10' },
    });
    expect(ok.split).toEqual({ ana: 6000, bruno: 3000, carla: 1000 });

    const missing = computeDraft({ ...base, kind: 'percent', values: { ana: '50', bruno: '30', carla: '10' } });
    expect(missing.split).toBeNull();
    expect(missing.remaining).toBe(1000);
    expect(missing.error).toContain('falta 10 %');

    const extra = computeDraft({ ...base, kind: 'percent', values: { ana: '50', bruno: '50', carla: '0,5' } });
    expect(extra.remaining).toBe(-50);
    expect(extra.error).toContain('sobra 0,5 %');
  });

  it('por importe fijo exige que cuadre al céntimo', () => {
    const ok = computeDraft({ ...base, kind: 'exact', values: { ana: '40', bruno: '40,20', carla: '4' } });
    expect(ok.split).toEqual({ ana: 4000, bruno: 4020, carla: 400 });

    const bad = computeDraft({ ...base, kind: 'exact', values: { ana: '40', bruno: '40', carla: '4' } });
    expect(bad.split).toBeNull();
    expect(bad.remaining).toBe(20);
    expect(bad.error).toContain('0,20');
  });

  it('por partes (2 adultos y un niño)', () => {
    const r = computeDraft({ ...base, amount: '50', kind: 'shares', values: { ana: '2', bruno: '2', carla: '1' } });
    expect(r.split).toEqual({ ana: 2000, bruno: 2000, carla: 1000 });
  });

  it('varios pagadores: deben sumar el total', () => {
    const ok = computeDraft({ ...base, payerAmounts: { ana: '40', bruno: '44,20', carla: '' } });
    expect(ok.payers).toEqual([
      { member_id: 'ana', amount_cents: 4000 },
      { member_id: 'bruno', amount_cents: 4420 },
    ]);
    const bad = computeDraft({ ...base, payerAmounts: { ana: '40', bruno: '40' } });
    expect(bad.error).toContain('faltan');
  });

  it('rechaza importes y datos que no valen', () => {
    expect(computeDraft({ ...base, amount: '' }).error).not.toBeNull();
    expect(computeDraft({ ...base, amount: '-5' }).error).not.toBeNull();
    expect(computeDraft({ ...base, payerId: null }).error).not.toBeNull();
    expect(computeDraft({ ...base, participants: [] }).error).not.toBeNull();
    expect(
      computeDraft({ ...base, kind: 'shares', values: { ana: '0', bruno: '0', carla: '0' } }).error,
    ).not.toBeNull();
  });
});

describe('porcentajes', () => {
  it('parsePercent', () => {
    expect(parsePercent('33,33')).toBe(3333);
    expect(parsePercent('50')).toBe(5000);
    expect(parsePercent('12.5')).toBe(1250);
    expect(parsePercent('100')).toBe(10000);
    expect(parsePercent('101')).toBeNull();
    expect(parsePercent('1,234')).toBeNull();
    expect(parsePercent('abc')).toBeNull();
  });

  it('evenPercents suma 100 % exacto', () => {
    const v = evenPercents(['a', 'b', 'c']);
    expect(v).toEqual({ a: '33,34', b: '33,33', c: '33,33' });
    expect(formatBasisPoints(3350)).toBe('33,5');
  });

  it('usa el reparto acordado si suma 100 %', () => {
    expect(defaultValues('percent', ['a', 'b'], { agreed: { a: 6000, b: 4000 } })).toEqual({ a: '60', b: '40' });
    expect(defaultValues('percent', ['a', 'b'], { agreed: { a: 6000, b: null } })).toEqual({ a: '50', b: '50' });
  });

  it('el importe fijo arranca repartido a partes iguales', () => {
    expect(defaultValues('exact', ['a', 'b', 'c'], { total: 8420 })).toEqual({ a: '28,07', b: '28,07', c: '28,06' });
  });
});

describe('myBalanceEffect (vista previa del saldo antes de guardar)', () => {
  it('90 € pagados por la otra parte a medias: debes 45 €', () => {
    const r = computeDraft({ ...base, amount: '90', payerId: 'bruno', participants: ['ana', 'bruno'] });
    expect(myBalanceEffect(r, 'ana')).toBe(-4500);
    expect(myBalanceEffect(r, 'bruno')).toBe(4500);
  });

  it('84,20 € pagados por ti entre tres: te deberán 56,13 €', () => {
    const r = computeDraft({ ...base, amount: '84,20', payerId: 'ana', participants: ['ana', 'bruno', 'carla'] });
    const mine = r.split!.ana;
    expect(myBalanceEffect(r, 'ana')).toBe(8420 - mine);
  });

  it('sin importe o sin participar: nada que mostrar', () => {
    expect(myBalanceEffect(computeDraft({ ...base, amount: '' }), 'ana')).toBeNull();
    const r = computeDraft({ ...base, amount: '30', payerId: 'bruno', participants: ['bruno', 'carla'] });
    expect(myBalanceEffect(r, 'ana')).toBeNull();
  });
});
