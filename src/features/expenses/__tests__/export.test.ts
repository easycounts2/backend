import { buildCsv, buildReportHtml, centsPlain, csvCell, escapeHtml, exportFileName } from '../export';
import type { Ledger } from '../hooks';

const group = {
  name: 'Piso <Malasaña>',
  currency: 'EUR',
  members: [
    { id: 'a', display_name: 'Ana' },
    { id: 'b', display_name: 'Bruno' },
  ],
} as never;

const ledger: Ledger = {
  expenses: [
    {
      id: 'e1',
      group_id: 'g',
      description: 'Compra; "grande"',
      category: 'supermercado',
      amount_cents: 8420,
      currency: 'EUR',
      split: 'equal',
      status: 'accepted',
      is_extraordinary: false,
      spent_at: '2026-12-20',
      note: '=HYPERLINK("x")',
      version: 1,
      created_by: 'u',
      created_at: '2026-12-20',
      preapproval_id: null,
      receipt_path: null,
      payers: [{ member_id: 'a', amount_cents: 8420 }],
      shares: [
        { member_id: 'a', amount_cents: 4210 },
        { member_id: 'b', amount_cents: 4210 },
      ],
      approvals: [],
      messages: [],
      approval_mode: null,
      decide_by: null,
      doc_due: null,
      disputed_by: null,
    },
  ],
  balances: [
    { member_id: 'a', paid_cents: 8420, owed_cents: 4210, settled_cents: -2675, net_cents: 1535 },
    { member_id: 'b', paid_cents: 0, owed_cents: 4210, settled_cents: 2675, net_cents: -1535 },
  ],
  settlements: [
    {
      id: 's1',
      group_id: 'g',
      from_member: 'b',
      to_member: 'a',
      amount_cents: 2675,
      method: 'bizum',
      settled_on: '2026-12-21',
      note: null,
      created_by: 'u',
      created_at: '2026-12-21',
      voided_at: null,
      void_reason: null,
      confirmed_at: null,
      confirmed_by: null,
    },
  ],
  preapprovals: [],
};

describe('exportar', () => {
  it('importes en formato español sin perder céntimos', () => {
    expect(centsPlain(8420)).toBe('84,20');
    expect(centsPlain(2675)).toBe('26,75');
    expect(centsPlain(-5)).toBe('-0,05');
  });

  it('CSV con punto y coma, BOM, comillas escapadas y sin fórmulas', () => {
    const csv = buildCsv(group, ledger);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Compra; ""grande"""');
    expect(csv).toContain('84,20');
    expect(csv).toContain('26,75');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-15,35')).toBe('-15,35');
  });

  it('el PDF escapa el HTML y lista saldos y pagos sugeridos', () => {
    const html = buildReportHtml(group, ledger, '21/12/2026');
    expect(html).toContain('Piso &lt;Malasaña&gt;');
    expect(html).not.toContain('<Malasaña>');
    expect(html).toContain('Bruno → Ana');
    expect(escapeHtml(`<a href="x">'`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;');
  });

  it('nombre de archivo limpio', () => {
    expect(exportFileName('Piso Malasaña / 2026', 'csv', '2026-12-21')).toBe(
      'easycounts-piso-malasana-2026-2026-12-21.csv',
    );
  });
});
