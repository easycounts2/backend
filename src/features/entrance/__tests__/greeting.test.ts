import { greetingName, nameLines } from '../greeting';
import { shouldPlay } from '../policy';

describe('saludo', () => {
  it.each([
    ['Sergio', 'Sergio'],
    ['  María   José ', 'María José'],
    ['Maximiliana Fernández de Córdoba', 'Maximiliana'],
    ['', null],
    ['   ', null],
    ['...', null],
    ['ana@example.com', null],
    [undefined, null],
    ['李小龍', '李小龍'],
  ])('%p → %p', (raw, want) => expect(greetingName(raw)).toBe(want));

  it('parte los nombres larguísimos sin perder el guion ni duplicarlo', () => {
    expect(nameLines('Sergio')).toEqual(['Sergio']);
    expect(nameLines('Maximiliana-Guadalupe')).toEqual(['Maximiliana-', 'Guadalupe']);
    expect(nameLines('Wolfeschlegelstein')).toEqual(['Wolfeschl-', 'egelstein']);
    expect(nameLines('W'.repeat(60)).at(-1)).toMatch(/…$/);
    for (const l of nameLines('W'.repeat(60))) expect(l.length).toBeLessThanOrEqual(15);
  });
});

describe('quién la ve', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const user = { created_at: '2026-12-22T11:59:00Z', user_metadata: {} };
  it('una cuenta nueva, una vez', () => {
    expect(shouldPlay(user, false, now)).toBe(true);
    expect(shouldPlay(user, true, now)).toBe(false);
    expect(shouldPlay({ ...user, user_metadata: { entrada_vista: true } }, false, now)).toBe(false);
  });
  it('ni invitados sin cuenta, ni cuentas de antes, ni sin sesión', () => {
    expect(shouldPlay({ ...user, is_anonymous: true }, false, now)).toBe(false);
    expect(shouldPlay({ ...user, created_at: '2026-11-01T00:00:00Z' }, false, now)).toBe(false);
    expect(shouldPlay({ user_metadata: {} }, false, now)).toBe(false);
    expect(shouldPlay(undefined, false, now)).toBe(false);
  });
});
