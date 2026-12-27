import { readFileSync } from 'fs';
import { join } from 'path';

import { t } from '@/i18n';

import { cleanReference, isPublicReason, noticeUrl, PUBLIC_REASONS } from '../rules';

it('los motivos son los del servidor, y todos tienen texto', () => {
  const sql = readFileSync(
    join(__dirname, '../../../../supabase/migrations/20261227230000_denuncias_y_avisos.sql'),
    'utf8',
  );
  const list = sql.match(/reason text not null check \(reason in \(([^)]*)\)/)![1];
  expect([...list.matchAll(/'([a-z]+)'/g)].map((m) => m[1]).sort()).toEqual([...PUBLIC_REASONS].sort());
  expect(PUBLIC_REASONS.filter((r) => !t.reports.reasons[r])).toEqual([]);
  expect(isPublicReason('oponerse')).toBe(true);
  expect(isPublicReason('javascript:')).toBe(false);
});

it('la referencia se entiende escrita de varias formas', () => {
  expect(cleanReference('A1B2C-3D4E5')).toBe('A1B2C-3D4E5');
  expect(cleanReference(' a1b2c 3d4e5 ')).toBe('A1B2C-3D4E5');
  expect(cleanReference('A1B2C')).toBeNull();
  expect(cleanReference('ZZZZZ-ZZZZZ')).toBeNull();
});

it('el enlace del aviso no lleva nombres ni grupo', () => {
  expect(noticeUrl('https://ejemplo.es/')).toBe('https://ejemplo.es/sin-cuenta');
});
