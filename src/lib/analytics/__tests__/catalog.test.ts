import { bucketDuration, EVENTS, sanitize } from '../catalog';

describe('catálogo de eventos', () => {
  it('rechaza eventos que no están en el catálogo', () => {
    expect(sanitize('expense_amount', { amount: 8420 })).toBeNull();
  });

  it('descarta importes, conceptos y claves desconocidas', () => {
    const clean = sanitize('expense_created', {
      first: true,
      split: 'equal',
      amount_cents: 8420,
      description: 'Cena con Ana',
      group_id: '9b1c-uuid',
      email: 'ana@example.com',
    });
    expect(clean).toEqual({ first: true, split: 'equal' });
  });

  it('descarta valores fuera de la lista aunque la clave exista', () => {
    expect(sanitize('expense_created', { split: 'Cena 84,20 €', source: 'manual' })).toEqual({ source: 'manual' });
    expect(sanitize('settlement_recorded', { method: 'IBAN ES12 3456' })).toEqual({});
  });

  it('solo admite sí/no en las propiedades booleanas', () => {
    expect(sanitize('expense_created', { first: 'yes' })).toEqual({});
  });

  it('convierte duraciones en tramos y nunca envía el número', () => {
    expect(bucketDuration(0)).toBe('<10s');
    expect(bucketDuration(29_999)).toBe('<30s');
    expect(bucketDuration(30_000)).toBe('<60s');
    expect(bucketDuration(3_600_000)).toBe('>=600s');
    expect(sanitize('signup_completed', { duration: 42_000 })).toEqual({ duration: '<60s' });
    expect(sanitize('signup_completed', { duration: -1 })).toEqual({});
    expect(sanitize('signup_completed', { duration: Number.NaN })).toEqual({});
  });

  it('ninguna propiedad del catálogo puede llevar texto libre ni importes', () => {
    const forbidden = /amount|cents|importe|desc|concept|name|email|phone|iban|id$|_id|note|reason_text/i;
    for (const [event, spec] of Object.entries(EVENTS)) {
      for (const [key, s] of Object.entries(spec)) {
        expect({ event, key, ok: !forbidden.test(key) }).toEqual({ event, key, ok: true });
        expect(['bool', 'duration'].includes(s as string) || Array.isArray(s)).toBe(true);
      }
    }
  });
});
