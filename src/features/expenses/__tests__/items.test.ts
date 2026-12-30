import { NOTE_MAX, withBreakdown, withoutBreakdown } from '../breakdown';
import { computeDraft, type ExpenseDraft, itemsTotal, type SplitItem } from '../draft';

const ids = ['ana', 'bruno', 'carla'];
const item = (name: string, amount: string, who: string[] | null = null): SplitItem => ({
  key: name,
  name,
  amount,
  who,
});
const draft = (amount: string, items: SplitItem[]): ExpenseDraft => ({
  description: 'Cena',
  amount,
  category: null,
  payerId: 'ana',
  kind: 'exact',
  participants: ids,
  values: {},
  items,
});
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe('reparto por cosas', () => {
  it('cada cosa a los suyos y lo demás entre todos', () => {
    const r = computeDraft(
      draft('30', [item('Vino', '12', ['ana', 'bruno']), item('Pan', '3'), item('Pescado', '9', ['carla'])]),
    );
    // Quedan 9 €, contando el pan: 3 € por persona.
    expect(r.split).toEqual({ ana: 900, bruno: 900, carla: 1200 });
    expect(r.shares.every((s) => s.weight === null)).toBe(true);
  });

  it('los céntimos sueltos no caen siempre en la misma persona', () => {
    const r = computeDraft(draft('0,06', [item('a', '0,03', ['ana', 'bruno']), item('b', '0,03', ['ana', 'bruno'])]));
    expect(r.split).toEqual({ ana: 3, bruno: 3, carla: 0 });
    // El que sobra de lo común, tampoco: 12,51 € entre dos y 4 € entre tres.
    const dinner = computeDraft(draft('16,51', [item('Vino', '12,51', ['ana', 'bruno']), item('Pan', '3')]));
    expect(dinner.split).toEqual({ ana: 759, bruno: 759, carla: 133 });
  });

  it('suma el total con cualquier importe', () => {
    for (let c = 1000; c < 1400; c++) {
      const amount = `${Math.floor(c / 100)},${String(c % 100).padStart(2, '0')}`;
      const r = computeDraft(draft(amount, [item('a', '3,33', ['ana', 'carla']), item('b', '1,01', ['bruno'])]));
      expect(sum(r.split!)).toBe(c);
    }
  });

  it('si cuestan más que el total, lo dice; sin precio aún, no estorban', () => {
    expect(computeDraft(draft('10', [item('Vino', '12,50', ['ana'])])).error).toContain('2,50');
    expect(computeDraft(draft('10', [item('', '')])).error).toBeNull();
    expect(computeDraft(draft('10', [item('Vino', 'x', ['ana'])])).error).not.toBeNull();
    expect(itemsTotal([item('a', '3,33'), item('b', ''), item('c', '1')])).toBe(433);
  });

  it('quien ya no entra en el gasto no se lleva nada', () => {
    const d = { ...draft('10', [item('Vino', '4', ['carla'])]), participants: ['ana', 'bruno'] };
    expect(computeDraft(d).split).toEqual({ ana: 500, bruno: 500 });
  });
});

describe('el desglose en la nota', () => {
  const name = (id: string) => ({ ana: 'Ana', bruno: 'Bruno', carla: 'Carla' })[id]!;
  const flat = (s: string) => s.replace(/\u00a0|\u202f/g, ' ');

  it('dice cada cosa, cuánto y para quién, detrás de lo escrito', () => {
    const items = [item('Vino', '12', ['ana', 'bruno']), item('Pan', '3')];
    expect(flat(withBreakdown('Sin postre', items, ids, name, 'EUR'))).toBe(
      'Sin postre\nDesglose: Vino 12,00 € (Ana, Bruno) · Pan 3,00 € (todos)',
    );
  });

  it('al repetirlo sustituye al anterior, no se acumula', () => {
    const once = withBreakdown('Hola', [item('Vino', '12')], ids, name, 'EUR');
    expect(withBreakdown(once, [item('Vino', '12')], ids, name, 'EUR')).toBe(once);
    expect(withoutBreakdown(once)).toBe('Hola');
  });

  it('nunca pasa del máximo y dice cuántas faltan', () => {
    const many = Array.from({ length: 60 }, (_, i) => item(`Cosa número ${i}`, '1', ['ana']));
    const note = withBreakdown('x'.repeat(200), many, ids, name, 'EUR');
    expect(note.length).toBeLessThanOrEqual(NOTE_MAX);
    expect(note).toMatch(/y \d+ más$/);
  });
});
