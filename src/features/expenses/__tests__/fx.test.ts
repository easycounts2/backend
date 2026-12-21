import { ecbRateUrl, fetchEcbRate, hasEcbRate, parseRate, toGroupCents } from '../fx';

const fakeFetch = (body: unknown, ok = true) =>
  (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

describe('tipo de cambio', () => {
  it('80 £ a 1,1925 son 95,40 €', () => {
    expect(toGroupCents(8000, 1.1925)).toBe(9540);
    expect(toGroupCents(1000, 1.1925)).toBe(1193);
  });

  it('solo propone el BCE si publica las dos divisas', () => {
    expect(hasEcbRate('GBP', 'EUR')).toBe(true);
    expect(hasEcbRate('ARS', 'EUR')).toBe(false);
    expect(hasEcbRate('EUR', 'EUR')).toBe(false);
    expect(ecbRateUrl('GBP', 'EUR', '2026-12-20')).toBe(
      'https://api.frankfurter.dev/v2/rate/gbp/eur?date=2026-12-20&providers=ecb',
    );
  });

  it('lee el tipo y su fecha; nunca una fecha posterior al gasto', async () => {
    expect(await fetchEcbRate('GBP', 'EUR', '2026-12-20', fakeFetch({ rate: 1.1925, date: '2026-12-18' }))).toEqual({
      rate: 1.1925,
      date: '2026-12-18',
      source: 'ecb',
    });
    expect((await fetchEcbRate('GBP', 'EUR', '2026-12-20', fakeFetch({ rate: 1.2, date: '2026-12-22' })))?.date).toBe(
      '2026-12-20',
    );
  });

  it('sin tipo, error o sin red devuelve null', async () => {
    expect(await fetchEcbRate('GBP', 'EUR', '2026-12-20', fakeFetch({ message: 'x' }))).toBeNull();
    expect(await fetchEcbRate('GBP', 'EUR', '2026-12-20', fakeFetch({}, false))).toBeNull();
    const offline = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await fetchEcbRate('GBP', 'EUR', '2026-12-20', offline)).toBeNull();
    expect(await fetchEcbRate('ARS', 'EUR', '2026-12-20', fakeFetch({ rate: 1 }))).toBeNull();
  });

  it('tipo escrito a mano', () => {
    expect(parseRate('1,1925')).toBe(1.1925);
    expect(parseRate('0.00095')).toBe(0.00095);
    expect(parseRate('0')).toBeNull();
    expect(parseRate('1,2,3')).toBeNull();
    expect(parseRate('abc')).toBeNull();
  });
});
