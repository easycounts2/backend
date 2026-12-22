import { readFileSync } from 'fs';
import { join } from 'path';

import { PHRASES } from '../phrases';

test('las frases de la app son exactamente las que admite el servidor', () => {
  const sql = readFileSync(join(__dirname, '../../../../supabase/migrations/20261223091000_sin_mensajes.sql'), 'utf8');
  const body = sql.match(/neutral_phrases\(\)[\s\S]*?array\[([\s\S]*?)\]/)![1];
  const server = [...body.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const app = Object.values(PHRASES).flatMap((l) => Object.values(l).flat());
  expect([...app].sort()).toEqual([...server].sort());
});
