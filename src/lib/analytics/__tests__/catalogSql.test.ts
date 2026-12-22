import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { bucketDuration, DURATION_BUCKETS, EVENTS } from '../catalog';

const dir = join(__dirname, '../../../../supabase/migrations');
const files = readdirSync(dir)
  .sort()
  .map((f) => readFileSync(join(dir, f), 'utf8'));
/** La última migración que define la función es la que vale. */
const last = (name: string) => files.filter((s) => s.includes(`create or replace function private.${name}()`)).at(-1)!;

describe('el servidor usa el mismo catálogo que la app', () => {
  it('catálogo idéntico', () => {
    const m = last('event_catalog').match(/select '(\{.*\})'::jsonb/);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1])).toEqual(JSON.parse(JSON.stringify(EVENTS)));
  });

  it('mismos tramos de duración', () => {
    const m = last('duration_buckets').match(/array\[('<10s'[^\]]*)\]/);
    const server = m![1].split(',').map((x) => x.trim().replace(/'/g, ''));
    const client = [...DURATION_BUCKETS.map((b) => bucketDuration(b * 1000 - 1)), bucketDuration(1e9)];
    expect(server).toEqual(client);
  });
});
