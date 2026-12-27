import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { crc32, zip } from '../zip';

const text = (s: string) => new TextEncoder().encode(s);

describe('zip', () => {
  it('calcula el CRC-32 de referencia', () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('lo abre un programa que no es nuestro, con acentos y contenido idéntico', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zip-'));
    const photo = Uint8Array.from({ length: 5000 }, (_, i) => (i * 31) % 256);
    const file = join(dir, 'a.zip');
    writeFileSync(
      file,
      zip(
        [
          { name: 'mis-datos.json', data: text('{"ñ":"€"}') },
          { name: 'recibos/e1/año.jpg', data: photo },
          { name: 'vacío.txt', data: new Uint8Array() },
        ],
        new Date(2026, 11, 27, 10, 30),
      ),
    );
    const py = `import zipfile,sys
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
print("|".join(z.namelist())); print(z.infolist()[0].date_time); open(sys.argv[2],"wb").write(z.read("recibos/e1/año.jpg"))`;
    const out = execFileSync('python3', ['-c', py, file, join(dir, 'b')], {
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    }).toString();
    expect(out).toBe('mis-datos.json|recibos/e1/año.jpg|vacío.txt\n(2026, 12, 27, 10, 30, 0)\n');
    expect(new Uint8Array(readFileSync(join(dir, 'b')))).toEqual(photo);
  });
});
