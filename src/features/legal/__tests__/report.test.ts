import {
  buildLegalCsv,
  buildLegalHtml,
  buildMediatorUrl,
  grantState,
  isMediatorToken,
  legalTotals,
  missingApprovals,
  versionLines,
} from '../report';
import type { LegalContent, LegalVersion } from '../types';

const content: LegalContent = {
  group: { name: 'Lucas <script>', kind: 'coparentalidad', currency: 'EUR' },
  period: { from: '2026-01-01', to: '2026-12-21' },
  generated_at: '2026-12-21T10:00:00Z',
  members: [{ name: 'Ana', role: 'owner', joined_at: '2026-01-01T00:00:00Z', left_at: null, has_account: true }],
  expenses: [
    {
      id: '1',
      spent_at: '2026-12-01',
      description: 'Dentista',
      category: 'salud',
      child: 'Lucas',
      amount_cents: 9000,
      status: 'rejected',
      approval_mode: 'ask',
      extraordinary: false,
      note: null,
      has_receipt: true,
      created_at: '2026-12-01T10:00:00Z',
      deleted_at: null,
      deleted_reason: null,
      payers: [{ name: 'Ana', amount_cents: 9000 }],
      shares: [{ name: 'Ana', amount_cents: 4500 }],
      decisions: [
        {
          name: 'Bruno',
          decision: 'rejected',
          reason: 'No lo hablamos',
          decided_at: '2026-12-02T10:00:00Z',
          by_silence: false,
        },
      ],
      messages: [],
    },
    {
      id: '2',
      spent_at: '2026-12-03',
      description: 'Ropa',
      category: 'ropa',
      child: null,
      amount_cents: 4000,
      status: 'accepted',
      approval_mode: 'ask',
      extraordinary: false,
      note: null,
      has_receipt: false,
      created_at: '2026-12-03T10:00:00Z',
      deleted_at: null,
      deleted_reason: null,
      payers: [],
      shares: [],
      decisions: [],
      messages: [],
    },
    {
      id: '3',
      spent_at: '2026-12-04',
      description: 'Borrado',
      category: null,
      child: null,
      amount_cents: 100,
      status: 'accepted',
      approval_mode: null,
      extraordinary: false,
      note: null,
      has_receipt: false,
      created_at: '2026-12-04T10:00:00Z',
      deleted_at: '2026-12-05T10:00:00Z',
      deleted_reason: 'Duplicado',
      payers: [],
      shares: [],
      decisions: [],
      messages: [],
    },
  ],
  settlements: [],
  rules: [],
  silence_agreed: false,
  balances_now: { Ana: 4500 },
};

it('totales: solo aceptados y no borrados', () => {
  expect(legalTotals(content)).toEqual({ accepted: 4000, expenses: 3, deleted: 1, rejected: 1, disputed: 0 });
});

it('el HTML escapa, incluye motivos, borrados y la huella', () => {
  const html = buildLegalHtml(content, 'abc123');
  expect(html).toContain('Lucas &lt;script&gt;');
  expect(html).not.toContain('<script>');
  expect(html).toContain('No lo hablamos');
  expect(html).toContain('Duplicado');
  expect(html).toContain('SHA-256: abc123');
});

it('estado del acceso', () => {
  const now = new Date('2026-12-21T12:00:00Z');
  expect(grantState({ activated_at: null, expires_at: null, revoked_at: null }, now)).toBe('proposed');
  expect(grantState({ activated_at: 'x', expires_at: '2026-12-30T00:00:00Z', revoked_at: null }, now)).toBe('active');
  expect(grantState({ activated_at: 'x', expires_at: '2026-12-20T00:00:00Z', revoked_at: null }, now)).toBe('expired');
  expect(grantState({ activated_at: 'x', expires_at: '2026-12-30T00:00:00Z', revoked_at: 'y' }, now)).toBe('revoked');
});

it('faltan por aprobar solo quienes tienen cuenta y deciden', () => {
  const members = [
    { id: 'a', user_id: 'u1', left_at: null, role: 'owner' },
    { id: 'b', user_id: 'u2', left_at: null, role: 'member' },
    { id: 'c', user_id: 'u3', left_at: null, role: 'observer' },
    { id: 'd', user_id: null, left_at: null, role: 'member' },
    { id: 'e', user_id: 'u5', left_at: '2026-01-01', role: 'member' },
  ];
  expect(missingApprovals(members, [{ member_id: 'a' }]).map((m) => m.id)).toEqual(['b']);
});

it('enlace del mediador', () => {
  expect(buildMediatorUrl('abcdefghijklmnopqrstuvwxyz012345', 'https://x.app/')).toBe(
    'https://x.app/mediador/abcdefghijklmnopqrstuvwxyz012345',
  );
  expect(isMediatorToken('abcdefghijklmnopqrstuvwxyz012345')).toBe(true);
  expect(isMediatorToken('../../x')).toBe(false);
});

describe('versiones de un gasto', () => {
  const v = (x: Partial<LegalVersion>): LegalVersion => ({
    seq: 1,
    at: '2026-12-01T10:05:00+00:00',
    by: 'Ana',
    spent_at: '2026-12-01',
    description: 'Dentista',
    category: 'salud',
    child: null,
    amount_cents: 9000,
    status: 'pending',
    note: null,
    has_receipt: false,
    deleted_at: null,
    payers: [{ name: 'Ana', amount_cents: 9000 }],
    shares: [{ name: 'Ana', amount_cents: 9000 }],
    decisions: [{ name: 'Bruno', decision: null, reason: null }],
    ...x,
  });
  const no = v({
    seq: 2,
    by: 'Bruno',
    status: 'rejected',
    decisions: [{ name: 'Bruno', decision: 'rejected', reason: '=caro' }],
  });
  const edited = v({ seq: 3, at: '2026-12-03T23:30:00+00:00', amount_cents: 8420 });

  it('apuntar y decidir una vez no repite lo que ya se ve', () => {
    expect(versionLines({ versions: [v({}), no] }, 'EUR')).toEqual([]);
    expect(versionLines({}, 'EUR')).toEqual([]);
  });

  it('tras editar conserva el importe anterior, el rechazo y su motivo, con la hora del servidor', () => {
    const lines = versionLines({ versions: [v({}), no, edited] }, 'EUR').map((l) => l.replace(/\u00a0/g, ' '));
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('Bruno: rechazado («=caro»)');
    expect(lines[2]).toMatch(/^03\/12\/2026 23:30 UTC · Ana · importe: 90,00 € → 84,20 €/);
  });

  it('el PDF y el CSV llevan el mismo número de registro y la misma huella, y escapan el texto', () => {
    const c: LegalContent = {
      ...content,
      serial: 'n-1',
      ledger: { seq: 3, head: 'f'.repeat(64), since: '2026-12-01T10:00:00Z', intact: true },
      expenses: [
        { ...content.expenses[0], description: '=SUM(A1)', versions: [v({ description: '<b>x' }), no, edited] },
      ],
    };
    const h = 'a'.repeat(64);
    const [csv, html] = [buildLegalCsv(c, h), buildLegalHtml(c, h)];
    for (const out of [csv, html]) for (const x of ['n-1', h, 'f'.repeat(64)]) expect(out).toContain(x);
    expect(csv).toContain("'=SUM(A1)");
    expect(html).toContain('&lt;b&gt;x');
    expect(html).not.toContain('<b>x');
    expect(csv).toContain('una sola parte');
  });
});
