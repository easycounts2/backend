import { readFileSync } from 'fs';
import { join } from 'path';

import { bucketDuration, DURATION_BUCKETS, EVENTS } from '../catalog';

const sql = readFileSync(join(__dirname, '../../../../supabase/migrations/20261221220000_fase1_metricas.sql'), 'utf8');

describe('el servidor usa el mismo catálogo que la app', () => {
  it('catálogo idéntico', () => {
    const m = sql.match(/select '(\{.*\})'::jsonb/);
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
