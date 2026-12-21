import { findDate, itemizedSplit, parseReceipt } from '../receipt';

const MERCADONA = `MERCADONA, S.A.
C/ MAYOR 12 MADRID
NIF A-46103834
TEL. 912345678
21/12/2026 19:42 OP: 123456
FACTURA SIMPLIFICADA: 2345-012-567890
Descripción P. Unit Importe
1 LECHE ENTERA 6L 5,34
2 x PAN BARRA 0,60 1,20
1 ACEITE OLIVA 1L 8,95
0,532 kg PLATANO 1,99 €/kg 1,06
TOTAL (€) 16,55
TARJETA BANCARIA 16,55
IVA BASE IMPONIBLE CUOTA
4% 13,00 0,52`;

describe('parseReceipt', () => {
  it('lee comercio, fecha, total y líneas de un tique de supermercado', () => {
    const r = parseReceipt(MERCADONA);
    expect(r.merchant).toBe('MERCADONA, S.A.');
    expect(r.date).toBe('2026-12-21');
    expect(r.totalCents).toBe(1655);
    expect(r.lines.map((l) => l.amountCents)).toEqual([534, 120, 895, 106]);
    expect(r.lines[0].description).toBe('1 LECHE ENTERA 6L');
    expect(r.lines[1].description).toMatch(/^PAN BARRA/);
  });

  it('no inventa: sin total ni fecha legibles devuelve null', () => {
    const r = parseReceipt('Gracias por su visita\n31/02/2026\nxx 12');
    expect(r.totalCents).toBeNull();
    expect(r.date).toBeNull();
    expect(r.lines).toEqual([]);
  });

  it('ignora el subtotal y toma el último total', () => {
    const r = parseReceipt(
      'Bar Pepe\nCaña 2,50\nRación 9,00\nSubtotal 11,50\nTotal 11,50\nEntregado 20,00\nCambio 8,50',
    );
    expect(r.totalCents).toBe(1150);
    expect(r.lines).toHaveLength(2);
  });

  it('entiende miles con punto y el símbolo del euro', () => {
    expect(parseReceipt('Muebles SL\nSofá 1.234,56 €\nTOTAL A PAGAR 1.234,56 €').totalCents).toBe(123456);
  });
});

describe('findDate', () => {
  it('admite formatos habituales y rechaza fechas imposibles', () => {
    expect(findDate('Fecha: 05-01-27')).toBe('2027-01-05');
    expect(findDate('2026-12-21 10:00')).toBe('2026-12-21');
    expect(findDate('29.02.2027')).toBeNull();
  });
});

describe('itemizedSplit', () => {
  const lines = [
    { description: 'Pizza', amountCents: 1200 },
    { description: 'Ensalada', amountCents: 800 },
    { description: 'Agua', amountCents: 300 },
  ];

  it('asigna líneas y reparte lo compartido sin perder céntimos', () => {
    // total 23,01 → 1 céntimo de diferencia (redondeo) se reparte también
    const r = itemizedSplit(2301, lines, { 0: 'a', 1: 'b', 2: null }, ['a', 'b', 'c'])!;
    expect(r.a + r.b + r.c).toBe(2301);
    expect(r.a).toBe(1200 + 101);
    expect(r.b).toBe(800 + 100);
    expect(r.c).toBe(100);
  });

  it('todo compartido equivale a partes iguales', () => {
    const r = itemizedSplit(8420, lines, {}, ['a', 'b', 'c'])!;
    expect(Object.values(r).reduce((s, v) => s + v, 0)).toBe(8420);
  });

  it('rechaza un tique cuyas líneas asignadas superan el total', () => {
    expect(itemizedSplit(1000, lines, { 0: 'a' }, ['a', 'b'])).toBeNull();
  });

  it('ignora asignaciones a personas que ya no participan', () => {
    const r = itemizedSplit(2300, lines, { 0: 'z' }, ['a', 'b'])!;
    expect(r).toEqual({ a: 1150, b: 1150 });
  });
});
