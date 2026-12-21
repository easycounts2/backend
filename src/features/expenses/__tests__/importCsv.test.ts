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
      '20/12/2026;Gasto;Compra;Supermercado;84,20;EUR;Ana: 84,20;Ana: 28,07 | Bruno: 28,07;Aceptado;',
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
});
