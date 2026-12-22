import { isNetworkError } from '../offlineCache';

describe('lectura sin conexión', () => {
  it('solo cuenta como sin conexión los fallos de red', () => {
    expect(isNetworkError(new TypeError('Network request failed'))).toBe(true);
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError({ code: '42501', message: 'No perteneces a este grupo' })).toBe(false);
    expect(isNetworkError(null)).toBe(false);
  });
});
