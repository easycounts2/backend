import { demoTransactions } from '../demoProvider';
import { connectionStatus, consentExpiry, isShareable, previewForGroup, sanitizeConcept } from '../rules';
import type { BankConnection } from '../types';

describe('concepto saneado: el grupo no ve datos bancarios', () => {
  it('quita tarjeta, IBAN, referencias y prefijos', () => {
    expect(sanitizeConcept('COMPRA TARJ 4532********1234 MERCADONA VALENCIA')).toBe('Mercadona valencia');
    expect(sanitizeConcept('TRANSF. ALQUILER DICIEMBRE ES12 3456 7890 1234 5678')).toBe('Alquiler diciembre');
    expect(sanitizeConcept('RECIBO IBERDROLA CLIENTES SAU REF 2026120001')).toBe('Iberdrola clientes');
    expect(sanitizeConcept('4532 1234 5678 9012')).toBe('Gasto');
  });

  it('ningún movimiento de ejemplo deja pasar números largos ni asteriscos', () => {
    for (const tx of demoTransactions(new Date('2026-12-21'))) {
      const d = previewForGroup(tx).description;
      expect(d).not.toMatch(/\d{4,}|\*/);
    }
  });

  it('la vista previa solo lleva concepto saneado, importe positivo, fecha y categoría', () => {
    const tx = demoTransactions(new Date('2026-12-21')).find((x) => x.amountCents < 0)!;
    expect(Object.keys(previewForGroup(tx)).sort()).toEqual([
      'amountCents',
      'category',
      'date',
      'description',
      'hasReceipt',
    ]);
    expect(previewForGroup(tx).amountCents).toBe(-tx.amountCents);
  });

  it('los abonos no se comparten', () => {
    const txs = demoTransactions(new Date('2026-12-21'));
    expect(txs.some((x) => x.amountCents > 0 && isShareable(x))).toBe(false);
  });
});

describe('consentimiento PSD2', () => {
  const base = (granted: string, extra: Partial<BankConnection> = {}): BankConnection => ({
    mode: 'demo',
    institutionName: 'Demo',
    accounts: [],
    selectedAccountIds: [],
    consentGrantedAt: granted,
    consentExpiresAt: consentExpiry(new Date(granted)).toISOString(),
    lastSyncAt: null,
    lastError: null,
    ...extra,
  });

  it('caduca a los 180 días y avisa en los últimos 14', () => {
    const c = base('2026-01-01T00:00:00Z');
    expect(connectionStatus(c, new Date('2026-03-01T00:00:00Z'))).toBe('connected');
    expect(connectionStatus(c, new Date('2026-06-25T00:00:00Z'))).toBe('expiring');
    expect(connectionStatus(c, new Date('2026-07-01T00:00:00Z'))).toBe('expired');
    expect(connectionStatus(null)).toBe('none');
    expect(connectionStatus(base('2026-01-01T00:00:00Z', { lastError: 'x' }))).toBe('error');
  });

  it('los movimientos de demo son estables entre sincronizaciones', () => {
    const a = demoTransactions(new Date('2026-12-21')).map((x) => x.id);
    const b = demoTransactions(new Date('2026-12-21')).map((x) => x.id);
    expect(a).toEqual(b);
  });
});
