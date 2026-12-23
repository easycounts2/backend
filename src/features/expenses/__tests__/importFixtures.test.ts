import { readFileSync } from 'fs';
import { join } from 'path';

import { buildImport } from '../importCsv';

/**
 * Archivos de ejemplo con la forma de las exportaciones reales: BOM, CRLF, filas vacías, comillas,
 * nombres con tilde, importes de miles, pagos entre personas y la fila de total.
 * La forma de Tricount (bunq) cambia con las versiones: validar con una exportación real antes de anunciarlo.
 */
const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8');
const today = new Date('2026-12-22T12:00:00Z');

describe('importar exportaciones reales', () => {
  it('Splitwise: 5 gastos, sin pagos ni total, quien pagó por saldo positivo', () => {
    const members = [
      { id: 'a', display_name: 'Ana García' },
      { id: 'b', display_name: 'Bruno López' },
      { id: 'c', display_name: 'Carla Ruiz' },
    ];
    const { rows, error } = buildImport(fixture('splitwise.csv'), members, today);
    expect(error).toBeNull();
    expect(rows.map((r) => [r.description, r.amountCents, r.payerId, r.error])).toEqual([
      ['Mercadona', 8420, 'a', null],
      ['Cena en "La Tagliatella"', 9000, 'b', null],
      ['Fibra Digi', 3999, 'c', null],
      ['Luz Iberdrola', 123456, 'a', null],
      ['Taxi aeropuerto', 4500, 'c', null],
    ]);
    expect(rows.reduce((s, r) => s + (r.amountCents ?? 0), 0)).toBe(8420 + 9000 + 3999 + 123456 + 4500);
  });

  it('Tricount: gastos en negativo con coma decimal, fecha con hora; salta transferencias y avisa del ingreso', () => {
    const members = [
      { id: 'a', display_name: 'Ana' },
      { id: 'b', display_name: 'Bruno' },
    ];
    const { rows, error } = buildImport(fixture('tricount.csv'), members, today);
    expect(error).toBeNull();
    expect(rows.map((r) => [r.date, r.description, r.amountCents, r.payerId, r.error])).toEqual([
      ['2026-11-02', 'Supermercado Lidl', 6240, 'a', null],
      ['2026-11-03', 'Gasolina', 5500, 'b', null],
      ['2026-11-07', 'Cena Lisboa', 8000, 'a', null],
      // Antes se saltaba sin decirlo, y el total dejaba de cuadrar con el del archivo.
      ['2026-11-08', 'Ingreso devolución', -1500, 'a', 'Es una devolución: no se importa. Réstala del gasto original'],
    ]);
  });
});
