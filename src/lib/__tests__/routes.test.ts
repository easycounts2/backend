import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../..');

/** Sin su regla en Vercel, una página con parte variable da 404 al recargar o al abrirla desde un enlace. */
it('cada pantalla con dirección variable tiene su regla en vercel.json', () => {
  const { rewrites } = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')) as {
    rewrites: { destination: string }[];
  };
  const served = new Set(rewrites.map((r) => r.destination));
  const pages = (readdirSync(join(root, 'src/app'), { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.tsx') && f.includes('[') && !f.includes('_layout'))
    .map((f) => '/' + f.replace(/\([^)]*\)\//g, '').replace(/(\/index)?\.tsx$/, ''));
  expect(pages.length).toBeGreaterThan(15);
  expect(pages.filter((p) => !served.has(p))).toEqual([]);
});
