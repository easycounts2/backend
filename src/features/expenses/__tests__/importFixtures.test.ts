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

/**
 * Exportaciones sintéticas: gastos inventados con el resultado conocido de antemano, escritos con la forma que
 * documentan otros importadores (cabecera en el idioma de la cuenta, total con o sin fecha, apellidos).
 * No sustituyen a un archivo real.
 */
describe('exportaciones sintéticas', () => {
  const people = ['Ana García', 'Bruno López', 'Carla Ruiz'];
  const members = [
    { id: 'a', display_name: 'Ana' },
    { id: 'b', display_name: 'Bruno' },
    { id: 'c', display_name: 'Carla' },
  ];
  const who = { 'Ana García': 'a', 'Bruno López': 'b', 'Carla Ruiz': 'c' };
  const ids = ['a', 'b', 'c'];
  const money = (c: number) =>
    `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, '0')}`;

  // 300 gastos de 1,01 € a 1.500 €, con quien paga y repartos que cambian; el azar es fijo para poder repetirlo.
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const truth = Array.from({ length: 300 }, (_, i) => {
    const amount = 101 + rnd(150_000);
    const payer = rnd(3);
    const first = rnd(amount);
    const second = rnd(amount - first);
    const shares = [first, second, amount - first - second];
    // Quien paga tiene que deber menos del total: si no, su saldo es 0 y Splitwise no dice quién pagó.
    if (shares[payer] === amount) {
      shares[payer] -= 1;
      shares[(payer + 1) % 3] += 1;
    }
    return { name: `Gasto ${i}`, day: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`, amount, payer, shares };
  });
  const balance = ids.map((_, p) => truth.reduce((s, x) => s + (x.payer === p ? x.amount : 0) - x.shares[p], 0));
  const nets = (x: (typeof truth)[number]) => x.shares.map((s, p) => (p === x.payer ? x.amount : 0) - s);

  const languages = [
    [
      'inglés, total con fecha',
      'Date,Description,Category,Cost,Currency',
      'Payment',
      '2026-12-22,Total balance, , ,EUR',
    ],
    ['inglés, total sin fecha', 'Date,Description,Category,Cost,Currency', 'Payment', ',Total balance,, ,EUR'],
    ['español', 'Fecha,Descripción,Categoría,Coste,Moneda', 'Pago', '2026-12-22,Saldo total, , ,EUR'],
  ] as const;

  it.each(languages)('Splitwise en %s: 300 gastos dejan el mismo saldo, al céntimo', (_, head, payment, total) => {
    const csv = [
      `${head},${people.join(',')}`,
      '',
      ...truth.map((x) => [x.day, x.name, 'General', money(x.amount), 'EUR', ...nets(x).map(money)].join(',')),
      `2026-11-28,Bruno L. paga a Ana G.,${payment},26.75,EUR,-26.75,26.75,0.00`,
      '',
      `${total},${balance.map(money).join(',')}`,
    ].join('\r\n');
    const { rows, error, strangers } = buildImport(csv, members, today, 'EUR', who);
    expect([error, strangers]).toEqual([null, []]);
    expect(rows.filter((r) => r.error)).toEqual([]);
    expect(rows).toHaveLength(300);
    const got = ids.map((id) =>
      rows.reduce(
        (s, r) =>
          s +
          (r.payers.find((x) => x.member_id === id)?.amount_cents ?? 0) -
          (r.shares?.find((x) => x.member_id === id)?.amount_cents ?? 0),
        0,
      ),
    );
    expect(got).toEqual(balance);
    expect(rows.map((r) => r.amountCents)).toEqual(truth.map((x) => x.amount));
  });

  it('Tricount: 300 gastos en negativo y con coma dejan el mismo saldo', () => {
    const n = (c: number) => money(c).replace('.', ',');
    const csv = [
      `Title;Amount;Currency;Exchange rate;Amount in default currency;Date & time;Paid by;Type;Category;${people.map((p) => `Paid for ${p}`).join(';')}`,
      ...truth.map((x) =>
        [
          x.name,
          n(-x.amount),
          'EUR',
          1,
          n(-x.amount),
          `${x.day} 10:00`,
          people[x.payer],
          'Normal',
          '',
          ...x.shares.map(n),
        ].join(';'),
      ),
    ].join('\r\n');
    const { rows, error } = buildImport(csv, members, today, 'EUR', who);
    expect(error).toBeNull();
    expect(rows.filter((r) => r.error)).toEqual([]);
    const got = ids.map((id) =>
      rows.reduce(
        (s, r) =>
          s +
          (r.payers.find((x) => x.member_id === id)?.amount_cents ?? 0) -
          (r.shares?.find((x) => x.member_id === id)?.amount_cents ?? 0),
        0,
      ),
    );
    expect(got).toEqual(balance);
  });

  it('los nombres con apellido se preguntan una vez, y la fila es la que se ve al abrir el archivo', () => {
    const csv = [
      'Date,Description,Category,Cost,Currency,Ana García,Bruno López',
      '',
      '2026-11-02,Pan,General,10.00,EUR,5.00,-5.00',
      '2026-11-03,Agua,General,10.00,EUR,5.00,-5.00',
    ].join('\n');
    const first = buildImport(csv, members, today);
    expect(first.strangers).toEqual(['Ana García', 'Bruno López']);
    expect(first.rows.map((r) => [r.line, r.error])).toEqual([
      [3, '«Ana García» no está en el grupo'],
      [4, '«Ana García» no está en el grupo'],
    ]);
    expect(buildImport(csv, members, today, 'EUR', who).rows.every((r) => !r.error)).toBe(true);
    const same = buildImport(csv, members, today, 'EUR', { 'Ana García': 'a', 'Bruno López': 'a' });
    expect(same.rows[0].error).toBe('Hay dos nombres del archivo asignados a la misma persona');
  });

  it('un gasto sin importe en medio del archivo no se salta en silencio', () => {
    const csv = [
      'Date,Description,Category,Cost,Currency,Ana,Bruno',
      '2026-11-02,Sin importe,,,EUR,5.00,-5.00',
      '2026-11-03,Agua,General,10.00,EUR,5.00,-5.00',
      '2026-11-04,Total balance,,,EUR,5.00,-5.00',
    ].join('\n');
    expect(buildImport(csv, members, today).rows.map((r) => r.error)).toEqual(['Importe no válido', null]);
  });
});
