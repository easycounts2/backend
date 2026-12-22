import type { Ledger } from '../hooks';

const group = {
  name: 'Flat',
  currency: 'EUR',
  members: [
    { id: 'a', display_name: 'Ana' },
    { id: 'b', display_name: 'Leo' },
  ],
} as never;
const ledger = {
  expenses: [
    {
      id: 'e1',
      description: 'Bread, milk',
      category: 'supermercado',
      amount_cents: 123450,
      currency: 'EUR',
      status: 'accepted',
      spent_at: '2026-12-20',
      note: null,
      payers: [{ member_id: 'a', amount_cents: 123450 }],
      shares: [],
    },
  ],
  settlements: [],
  balances: [],
} as unknown as Ledger;

describe('exportar en inglés', () => {
  it('usa coma y punto decimal, y al importarlo en español sale el mismo importe', () => {
    let csv = '';
    jest.isolateModules(() => {
      jest.doMock('@/i18n', () => {
        const real = jest.requireActual('@/i18n');
        const { en } = jest.requireActual('@/i18n/en');
        jest.requireActual('@/domain').setMoneyLocale('en-GB');
        return { ...real, lang: 'en', t: en };
      });
      csv = require('../export').buildCsv(group, ledger);
      expect(require('../export').csvCell('-12.50')).toBe('-12.50');
    });
    expect(csv).toContain('20/12/2026,Expense,"Bread, milk"');
    expect(csv).toContain(',1234.50,EUR,');

    jest.dontMock('@/i18n');
    jest.resetModules();
    const { buildImport } = require('../importCsv');
    const rows = buildImport(csv, [{ id: 'a', display_name: 'Ana' }], new Date('2026-12-22T12:00:00Z'));
    const list = Array.isArray(rows) ? rows : rows.rows;
    expect(list[0]).toMatchObject({ amountCents: 123450, date: '2026-12-20', description: 'Bread, milk' });
  });
});
