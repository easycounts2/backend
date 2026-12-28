import { autorizado, type AvisoTienda, compraDeTienda } from '../../../../supabase/functions/_cobro/nucleo';

const clave = 'una-clave-inventada-de-pruebas';
const aviso: AvisoTienda = {
  type: 'INITIAL_PURCHASE',
  environment: 'PRODUCTION',
  app_user_id: 'persona',
  product_id: 'pase_anual',
  expiration_at_ms: Date.parse('2028-01-30T00:00:00Z'),
  subscriber_attributes: { group_id: { value: 'grupo' } },
};

describe('quién puede avisar de un cobro', () => {
  it('solo quien trae la clave entera', () => {
    expect(autorizado(`Bearer ${clave}`, clave)).toBe(true);
    for (const mala of [null, '', clave, 'Bearer ', `Bearer ${clave}x`, `Bearer ${clave.slice(0, -1)}`])
      expect(autorizado(mala, clave)).toBe(false);
  });
  it('sin clave configurada, o con una muy corta, no entra nadie', () => {
    expect(autorizado('Bearer undefined', undefined)).toBe(false);
    expect(autorizado('Bearer ', '')).toBe(false);
    expect(autorizado('Bearer corta', 'corta')).toBe(false);
  });
});

describe('qué avisos dan el pase', () => {
  it('una compra de verdad', () => {
    expect(compraDeTienda(aviso)).toEqual({
      p_group: 'grupo',
      p_user: 'persona',
      p_until: '2028-01-30T00:00:00.000Z',
      p_source: 'store',
      p_product: 'pase_anual',
    });
  });
  it('una compra de prueba no, salvo que se pida', () => {
    for (const environment of ['SANDBOX', undefined]) {
      expect(compraDeTienda({ ...aviso, environment })).toBeNull();
      expect(compraDeTienda({ ...aviso, environment }, true)).not.toBeNull();
    }
  });
  it('ni una baja, ni un aviso vacío, sin grupo o sin fecha', () => {
    for (const malo of [
      null,
      undefined,
      {},
      { ...aviso, type: 'CANCELLATION' },
      { ...aviso, type: 'EXPIRATION' },
      { ...aviso, subscriber_attributes: {} },
      { ...aviso, expiration_at_ms: null },
    ])
      expect(compraDeTienda(malo)).toBeNull();
  });
});
