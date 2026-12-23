import { buildVerifyUrl, cleanHash, parseReport, verdict } from '../verify';

const H = 'a1'.repeat(32);

test('la huella se limpia de lo que se cuela al copiar un PDF', () => {
  expect(cleanHash(` SHA-256: ${H.slice(0, 30)}\n ${H.slice(30).toUpperCase()} `)).toBe(H);
  expect(cleanHash(H.slice(1))).toBeNull();
  expect(cleanHash(`${H}0`)).toBeNull();
  expect(cleanHash('g'.repeat(64))).toBeNull();
  expect(cleanHash('')).toBeNull();
});

test('la huella viaja tras #, no como parámetro que queda en los registros', () => {
  expect(buildVerifyUrl(H, 'https://x.es/')).toBe(`https://x.es/verificar#${H}`);
});

test('el veredicto no da por bueno nada que falle', () => {
  expect(verdict({ found: false })).toBe('unknown');
  expect(verdict({ found: true, intact: false, chain: true })).toBe('altered');
  expect(verdict({ found: true, intact: true, chain: false })).toBe('chainBroken');
  expect(verdict({ found: true, intact: true, chain: true })).toBe('genuine');
  // Informe anterior al registro: vale por su huella, y la pantalla dice que no lleva registro.
  expect(verdict({ found: true, intact: true, chain: null })).toBe('genuine');
});

test('un archivo que no es un informe no se enseña', () => {
  expect(parseReport('hola')).toBeNull();
  expect(parseReport('null')).toBeNull();
  expect(parseReport('{"group":{"name":"x"}}')).toBeNull();
});
