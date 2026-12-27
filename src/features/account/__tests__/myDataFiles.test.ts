import { t } from '@/i18n';

import type { MyData } from '../myData';
import { deliverMyData, type MyFiles } from '../myDataFiles';

const now = new Date('2026-12-27T10:00:00Z');
const data = { format: 'easycounts.mis-datos' } as unknown as MyData;
const files: MyFiles = {
  photo: 'u1/avatar-1.png',
  receipts: [
    { path: 'g1/e1/uno.jpg', bytes: 6 },
    { path: 'g1/e2/dos.pdf', bytes: 6 },
    { path: 'g9/e3/tres.jpg', bytes: 6 },
  ],
  reports: [{ id: 'abcdef12-0', period_from: '2026-11-01', period_to: '2026-11-30', content: { total: 1 } }],
};
const read = async (_: string, path: string) => new TextEncoder().encode(path.slice(-6));

async function run(over: Partial<MyFiles> = {}, reader = read, limit?: number) {
  const out: { name: string; body: string }[] = [];
  const result = await deliverMyData(
    data,
    { ...files, ...over },
    reader,
    async (name, bytes) => void out.push({ name, body: new TextDecoder('latin1').decode(bytes) }),
    now,
    limit,
  );
  return { out, result };
}

describe('deliverMyData', () => {
  it('un solo archivo con el JSON, la foto, los recibos y los informes', async () => {
    const { out, result } = await run();
    expect(result).toEqual({ missing: 0, parts: 1 });
    expect(out.map((o) => o.name)).toEqual(['easycounts-mis-datos-2026-12-27.zip']);
    for (const name of [
      'mis-datos.json',
      t.profile.myDataReadme.file,
      'foto.png',
      'recibos/e1/uno.jpg',
      'recibos/e2/dos.pdf',
      'recibos/e3/tres.jpg',
      'informes/2026-11-01_2026-11-30_abcdef12.json',
    ])
      expect(out[0]!.body).toContain(name);
  });

  it('si pesa mucho sale en partes, sin perder ni repetir ninguno', async () => {
    const { out, result } = await run({}, read, 12);
    expect(result.parts).toBe(2);
    expect(out.map((o) => o.name)).toEqual([
      'easycounts-mis-datos-2026-12-27-parte-1.zip',
      'easycounts-mis-datos-2026-12-27-parte-2.zip',
    ]);
    const all = out.map((o) => o.body).join('');
    for (const r of ['e1/uno.jpg', 'e2/dos.pdf', 'e3/tres.jpg']) expect(all.split(`recibos/${r}`)).toHaveLength(3); // cabecera e índice
    expect(out[1]!.body).toContain('mis-datos.json');
  });

  it('un recibo que no se puede leer no tumba la descarga: se cuenta y se dice dentro', async () => {
    const { out, result } = await run({}, async (b, p) => {
      if (p.includes('dos')) throw new Error('404');
      return read(b, p);
    });
    expect(result.missing).toBe(1);
    expect(out[0]!.body).toContain('"files_not_included": [\n    "recibos/e2/dos.pdf"');
  });

  it('sin foto ni recibos también sale', async () => {
    const { out } = await run({ photo: null, receipts: [], reports: [] });
    expect(out).toHaveLength(1);
  });
});
