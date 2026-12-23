type Page<T> = PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>;

const PAGE = 500;

/**
 * Lee todas las filas de una consulta, página a página: la API nunca entrega más de un tope de golpe y no avisa
 * de que faltan. La consulta debe pedir `count: 'exact'` y un orden sin empates.
 * Si algo cambia entre dos páginas se empieza otra vez; una lista incompleta es un error, no un resultado.
 */
export async function readAll<T extends { id: string }>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows = new Map<string, T>();
    let read = 0;
    let total: number | null = null;
    for (;;) {
      const { data, error, count } = await page(read, read + PAGE - 1);
      if (error) throw error;
      if (total !== null && count !== total) break;
      total = count;
      for (const r of data ?? []) rows.set(r.id, r);
      read += data?.length ?? 0;
      if (rows.size === total && read === total) return [...rows.values()];
      if (!data?.length || total === null || read >= total) break;
    }
  }
  throw new Error('La lista ha llegado incompleta');
}
