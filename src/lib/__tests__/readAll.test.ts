import { readAll } from '../readAll';

/** Un servidor con `total` filas que nunca entrega más de `cap` de golpe, como PostgREST. */
const server = (total: number, cap = 1000) => {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    const data = Array.from({ length: total }, (_, i) => ({ id: `e${i}` })).slice(from, Math.min(to + 1, from + cap));
    return { data, error: null, count: total };
  };
  return { calls, page };
};

describe('leer todas las filas', () => {
  it.each([
    [0, 1],
    [199, 1],
    [500, 1],
    [501, 2],
    [2345, 5],
  ])('%i filas en %i peticiones, sin repetir ni saltar ninguna', async (total, requests) => {
    const s = server(total);
    const rows = await readAll(s.page);
    expect(new Set(rows.map((r) => r.id)).size).toBe(total);
    expect(rows).toHaveLength(total);
    expect(s.calls).toHaveLength(requests);
  });

  it('aguanta un tope del servidor más bajo que la página', async () => {
    expect(await readAll(server(450, 100).page)).toHaveLength(450);
  });

  it('si alguien borra una fila entre páginas, vuelve a empezar en vez de dejarse una', async () => {
    let ids = Array.from({ length: 700 }, (_, i) => ({ id: `e${i}` }));
    let calls = 0;
    const rows = await readAll(async (from, to) => {
      if (++calls === 2) ids = ids.slice(1);
      return { data: ids.slice(from, to + 1), error: null, count: ids.length };
    });
    expect(rows.map((r) => r.id)).toEqual(ids.map((r) => r.id));
  });

  it('nunca devuelve una lista incompleta: falla', async () => {
    await expect(readAll(async () => ({ data: [], error: null, count: 3 }))).rejects.toThrow();
    await expect(readAll(async () => ({ data: null, error: new Error('red'), count: null }))).rejects.toThrow('red');
  });
});
