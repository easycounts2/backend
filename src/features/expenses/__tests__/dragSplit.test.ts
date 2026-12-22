import { computeDraft, type ExpenseDraft, parsePercent } from '../draft';
import { dragSplit, evenShare } from '../dragSplit';

const base = (participants: string[], patch: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  description: 'Cena',
  amount: '100,01',
  category: null,
  payerId: 'yo',
  kind: 'equal',
  participants,
  values: {},
  ...patch,
});
const drag = (draft: ExpenseDraft, bp: number) => {
  const next = { ...draft, ...dragSplit(draft, computeDraft(draft).split!, 'yo', bp) };
  return { next, result: computeDraft(next) };
};

describe('dragSplit', () => {
  it('suma siempre 100 % y el total exacto, con cualquier tanto y número de personas', () => {
    for (const ids of [
      ['yo', 'a'],
      ['yo', 'a', 'b'],
      ['a', 'b', 'yo', 'c', 'd', 'e', 'f'],
    ])
      for (let bp = 100; bp <= 9900; bp += 100) {
        const { next, result } = drag(base(ids), bp);
        expect(result.error).toBeNull();
        expect(Object.values(result.split!).reduce((x, y) => x + y, 0)).toBe(10001);
        if (next.kind === 'percent')
          expect(ids.reduce((sum, id) => sum + parsePercent(next.values[id])!, 0)).toBe(10000);
      }
  });

  it('en la marca de partes iguales vuelve a ser a partes iguales', () => {
    const off = drag(base(['yo', 'a', 'b']), 5000).next;
    expect(off.kind).toBe('percent');
    expect(drag(off, evenShare(3)).next).toMatchObject({ kind: 'equal', values: {} });
  });

  it('los demás conservan la proporción que tenían', () => {
    const uneven = base(['yo', 'a', 'b'], {
      amount: '100',
      kind: 'percent',
      values: { yo: '40', a: '40', b: '20' },
    });
    expect(drag(uneven, 1000).next.values).toEqual({ yo: '10', a: '60', b: '30' });
  });

  it('si los demás no ponían nada, se lo reparten por igual', () => {
    const all = base(['yo', 'a', 'b'], { amount: '100', kind: 'percent', values: { yo: '100', a: '0', b: '0' } });
    expect(drag(all, 5000).next.values).toEqual({ yo: '50', a: '25', b: '25' });
  });
});
