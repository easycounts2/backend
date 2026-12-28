import { readFileSync } from 'fs';
import { join } from 'path';

import { bucketDuration, DURATION_BUCKETS, EVENTS } from '../catalog';

const migration = (name: string) => readFileSync(join(__dirname, '../../../../supabase/migrations', name), 'utf8');
/** La última migración que define el catálogo; los tramos siguen en la primera. */
const catalogSql = migration('20261228130000_avisos_y_grupos_vivos.sql');
const sql = migration('20261221220000_fase1_metricas.sql');

describe('el servidor usa el mismo catálogo que la app', () => {
  it('catálogo idéntico', () => {
    const m = catalogSql.match(/select '(\{.*\})'::jsonb/);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1])).toEqual(JSON.parse(JSON.stringify(EVENTS)));
  });

  it('mismos tramos de duración', () => {
    const m = sql.match(/array\[('<10s'[^\]]*)\]/);
    const server = m![1].split(',').map((x) => x.trim().replace(/'/g, ''));
    const client = [...DURATION_BUCKETS.map((b) => bucketDuration(b * 1000 - 1)), bucketDuration(1e9)];
    expect(server).toEqual(client);
  });
});
