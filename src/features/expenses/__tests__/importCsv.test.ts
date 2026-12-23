import { buildImport, parseCsv } from '../importCsv';

const members = [
  { id: 'a', display_name: 'Ana' },
  { id: 'b', display_name: 'Bruno' },
];
const today = new Date('2026-12-21T12:00:00');

describe('importar CSV', () => {
  it('lee comillas, punto y coma y saltos de línea dentro de una celda', () => {
    expect(parseCsv('a;b\n"x;1";"di ""hola""\nadiós"\n')).toEqual([
      ['a', 'b'],
      ['x;1', 'di "hola"\nadiós'],
    ]);
  });

  it('reconoce cabeceras sin tildes y valida cada fila', () => {
    const csv = [
      'Fecha;Concepto;Importe;Pagó;Categoría',
      '20/12/2026;Compra;84,20;ana;Supermercado',
      '19/12/2026;Cena;90,00 €;Bruno;restaurantes',
      '40/12/2026;Mal;10;Ana;',
      '18/12/2026;Taxi;10;Carla;',
    ].join('\n');
    const { rows, error } = buildImport(csv, members, today);
    expect(error).toBeNull();
    expect(rows.map((r) => [r.date, r.amountCents, r.payerId, r.category, r.error])).toEqual([
      ['2026-12-20', 8420, 'a', 'supermercado', null],
      ['2026-12-19', 9000, 'b', 'restaurantes', null],
      [null, 1000, 'a', null, 'Fecha no válida'],
      ['2026-12-18', 1000, null, null, '«Carla» no está en el grupo'],
    ]);
  });

  it('reimporta la exportación de easycounts: solo gastos, pagador «Ana: 84,20»', () => {
    const csv = [
      '\uFEFFFecha;Tipo;Concepto;Categoría;Importe;Moneda;Pagó;Reparto;Estado;Nota',
      '20/12/2026;Gasto;Compra;Supermercado;84,20;EUR;Ana: 84,20;Ana: 56,13 | Bruno: 28,07;Aceptado;',
      '21/12/2026;Pago;Bruno paga a Ana;Bizum;26,75;EUR;Bruno;Ana;Aceptado;',
    ].join('\r\n');
    const { rows } = buildImport(csv, members, today);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ description: 'Compra', amountCents: 8420, payerId: 'a', error: null });
  });

  it('avisa si faltan columnas', () => {
    expect(buildImport('a,b\n1,2', members, today).error).toMatch(/columnas/);
  });

  it('importa la exportación de Splitwise: quien pagó es quien tiene saldo positivo', () => {
    const csv = [
      'Date,Description,Category,Cost,Currency,Ana,Bruno',
      '2026-12-20,Mercadona,Groceries,84.20,EUR,42.10,-42.10',
      '2026-12-19,Dinner,Dining out,90.00,EUR,-45.00,45.00',
      '2026-12-21,Payment,Payment,26.75,EUR,-26.75,26.75',
      ',Total balance,,,EUR,-2.90,2.90',
    ].join('\n');
    const { rows, error } = buildImport(csv, members, today);
    expect(error).toBeNull();
    expect(rows.map((r) => [r.date, r.description, r.amountCents, r.payerId, r.category, r.error])).toEqual([
      ['2026-12-20', 'Mercadona', 8420, 'a', 'supermercado', null],
      ['2026-12-19', 'Dinner', 9000, 'b', 'restaurantes', null],
    ]);
  });

  it('importa la exportación de Tricount y salta las transferencias', () => {
    const csv = [
      'Title,Amount,Currency,Date,Paid by,Type',
      'Supermarket,84.20,EUR,20/12/2026,Ana,Normal',
      'Bruno pays Ana,26.75,EUR,21/12/2026,Bruno,Money transfer',
    ].join('\n');
    const { rows } = buildImport(csv, members, today);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ description: 'Supermarket', amountCents: 8420, payerId: 'a', error: null });
  });

  describe('no inventa cifras', () => {
    const build = (lines: string[], currency = 'EUR') => buildImport(lines.join('\n'), members, today, currency).rows;
    const HEAD = 'Fecha;Concepto;Importe;Pagó';

    it('una devolución (importe negativo) no entra como gasto', () => {
      const rows = build([HEAD, '20/12/2026;Zapatos;80,00;Ana', '21/12/2026;Devolución zapatos;-50,00;Ana']);
      expect(rows.map((r) => [r.amountCents, r.error])).toEqual([
        [8000, null],
        [-5000, 'Es una devolución: no se importa. Réstala del gasto original'],
      ]);
      // Aunque todo el archivo sea negativo: no se adivina el signo.
      expect(build([HEAD, '21/12/2026;Devolución;-50,00;Ana'])[0].error).toMatch(/devolución/);
    });

    it('en Tricount los gastos van en negativo: lo positivo es dinero que vuelve', () => {
      const head = 'Title;Amount;Currency;Exchange rate;Amount in default currency;Date;Paid by;Type';
      const rows = build([
        head,
        'Cena;-40,00;EUR;1;-40,00;20/12/2026;Ana;Normal',
        'Abono;15,00;EUR;1;15,00;21/12/2026;Ana;Normal',
      ]);
      expect(rows.map((r) => [r.amountCents, r.error === null])).toEqual([
        [4000, true],
        [-1500, false],
      ]);
    });

    it('otra moneda no se convierte 1 a 1', () => {
      const rows = build([
        'Date,Description,Cost,Currency,Paid by',
        '2026-12-20,Hotel,100.00,USD,Ana',
        '2026-12-20,Taxi,10.00,eur,Ana',
        '2026-12-20,Pan,2.00,,Ana',
      ]);
      expect(rows.map((r) => r.error)).toEqual(['Está en USD y el grupo va en EUR: apúntalo a mano', null, null]);
      expect(build([HEAD, '20/12/2026;Hotel;$100;Ana'])[0].error).toMatch(/Está en \$/);
      expect(build([HEAD, '20/12/2026;Hotel;$100;Ana'], 'USD')[0].error).toBeNull();
      expect(build([HEAD, '20/12/2026;Hotel;100 €;Ana'], 'USD')[0].error).toMatch(/Está en EUR/);
    });

    it('Tricount: vale el importe ya convertido, si la divisa principal es la del grupo', () => {
      const csv = [
        'Title;Amount;Currency;Exchange rate;Amount in default currency;Date;Paid by;Type;Paid for Ana;Paid for Bruno',
        'Cena;-40,00;EUR;1;-40,00;20/12/2026;Ana;Normal;20,00;20,00',
        'Hotel;-100,00;USD;0,9;-90,00;20/12/2026;Ana;Normal;75,00;25,00',
      ];
      expect(build(csv).map((r) => [r.amountCents, r.shares?.map((x) => x.amount_cents), r.error])).toEqual([
        [4000, [2000, 2000], null],
        [9000, [6750, 2250], null],
      ]);
      expect(build(csv, 'USD').every((r) => r.error)).toBe(true);
      // Sin ninguna fila en la divisa principal no se sabe cuál es.
      expect(build([csv[0], csv[2]])[0].error).toMatch(/no dice en qué moneda/);
    });

    it('respeta el reparto de la exportación de easycounts, también con varios pagadores', () => {
      const rows = build([
        'Fecha;Tipo;Concepto;Importe;Moneda;Pagó;Reparto',
        '20/12/2026;Gasto;Colegio;100,00;EUR;Ana: 60,00 | Bruno: 40,00;Ana: 70,00 | Bruno: 30,00',
        '20/12/2026;Gasto;Mal;100,00;EUR;Ana: 100,00;Ana: 70,00 | Bruno: 20,00',
        '20/12/2026;Gasto;Falta;100,00;EUR;Ana: 100,00;Ana: 70,00 | Carla: 30,00',
        '20/12/2026;Gasto;Pago corto;100,00;EUR;Ana: 60,00 | Bruno: 20,00;Ana: 50,00 | Bruno: 50,00',
      ]);
      expect(rows[0]).toMatchObject({
        error: null,
        split: 'exact',
        payers: [
          { member_id: 'a', amount_cents: 6000 },
          { member_id: 'b', amount_cents: 4000 },
        ],
        shares: [
          { member_id: 'a', amount_cents: 7000 },
          { member_id: 'b', amount_cents: 3000 },
        ],
      });
      expect(rows.slice(1).map((r) => r.error)).toEqual([
        'El reparto del archivo no suma el importe',
        '«Carla» no está en el grupo',
        'Lo pagado no suma el importe',
      ]);
    });

    it('Splitwise: 70/30 entra 70/30, y si no se sabe quién pagó se dice', () => {
      const rows = build([
        'Date,Description,Category,Cost,Currency,Ana,Bruno',
        '2026-12-20,Alquiler,Rent,"1,000.00",EUR,300.00,-300.00',
        '2026-12-20,Solo de Ana,General,20.00,EUR,0.00,0.00',
        '2026-12-20,Descuadrado,General,20.00,EUR,10.00,-9.00',
      ]);
      expect(rows[0].shares).toEqual([
        { member_id: 'a', amount_cents: 70000 },
        { member_id: 'b', amount_cents: 30000 },
      ]);
      expect(rows[1].error).toBe('El archivo no deja claro quién pagó');
      expect(rows[2].error).toBe('El reparto del archivo no suma el importe');
    });

    it('sin columna de reparto no hay reparto propio, y dos personas con el mismo nombre no se confunden', () => {
      expect(build([HEAD, '20/12/2026;Pan;2,00;Ana'])[0]).toMatchObject({ shares: null, split: 'equal' });
      const twins = [...members, { id: 'c', display_name: 'ANA' }];
      const { rows } = buildImport([HEAD, '20/12/2026;Pan;2,00;Ana'].join('\n'), twins, today, 'EUR');
      expect(rows[0].error).toBe('Hay más de una persona que se llama «Ana»');
    });
  });
});
