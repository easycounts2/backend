import { parseProviders } from '../authProviders';

describe('accesos sociales activos', () => {
  it('solo muestra los que Supabase tiene activos', () => {
    expect(parseProviders({ external: { apple: false, google: true, email: true } })).toEqual({
      apple: false,
      google: true,
    });
  });
  it('sin respuesta válida no muestra ninguno', () => {
    expect(parseProviders(null)).toEqual({ apple: false, google: false });
    expect(parseProviders({ external: { apple: 'true' } })).toEqual({ apple: false, google: false });
  });
});
