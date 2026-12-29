import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { SERVER_MESSAGES_EN, serverMessage } from '../serverMessages';

const dir = join(__dirname, '../../../supabase/migrations');
const raised = new Set(
  readdirSync(dir).flatMap((f) =>
    [...readFileSync(join(dir, f), 'utf8').matchAll(/raise exception\s+'((?:[^']|'')*)'/g)].map((m) =>
      m[1].replace(/''/g, "'"),
    ),
  ),
);

describe('mensajes del servidor', () => {
  it('cada mensaje de las migraciones está traducido, con los mismos datos', () => {
    expect(raised.size).toBeGreaterThan(100);
    expect([...raised].filter((m) => !SERVER_MESSAGES_EN[m])).toEqual([]);
    const holes = (s: string) => (s.replace(/%%/g, '').match(/%/g) ?? []).length;
    expect(Object.entries(SERVER_MESSAGES_EN).filter(([es, en]) => holes(es) !== holes(en))).toEqual([]);
  });

  it('los importes se leen como en pantalla, no en céntimos', () => {
    const raw = 'El reparto (8420 céntimos) no coincide con el total (123456 céntimos)';
    expect(serverMessage(raw, 'es')).toMatch(/^El reparto \(84,20\) no coincide con el total \(1\.?234,56\)$/);
    expect(serverMessage(raw, 'en')).toBe("The split (84.20) doesn't match the total (1,234.56)");
  });

  it('en castellano, el recibo de una compra es «tique» y la preaprobación, «permiso», como en las pantallas', () => {
    const shown = [...raised, 'Ha borrado el recibo que subió.'].map((m) => serverMessage(m, 'es'));
    expect(shown.filter((m) => /recibo |recibo:|preaprobaci/i.test(m))).toEqual([]);
    expect(serverMessage('Ha borrado el recibo que subió.', 'es')).toBe('Ha borrado el tique que subió.');
  });

  it('en inglés salen en inglés, y lo desconocido se enseña tal cual', () => {
    expect(serverMessage('Ese gasto no existe', 'en')).toBe("That expense doesn't exist");
    expect(serverMessage('Los porcentajes deben sumar 100 % (ahora suman 90)', 'en')).toBe(
      'The percentages must add up to 100% (they add up to 90)',
    );
    expect(serverMessage('Ese gasto no existe', 'es')).toBe('Ese gasto no existe');
    expect(serverMessage('Otra cosa', 'en')).toBe('Otra cosa');
  });
});
