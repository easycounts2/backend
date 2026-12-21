import { DEFAULT_PREFS, toggleKind } from '../notices';

describe('avisos', () => {
  it('silencia y reactiva un tipo sin duplicarlo', () => {
    const off = toggleKind(DEFAULT_PREFS, 'recurring', false);
    expect(off.mutedKinds).toEqual(['recurring']);
    expect(toggleKind(off, 'recurring', false).mutedKinds).toEqual(['recurring']);
    expect(toggleKind(off, 'recurring', true).mutedKinds).toEqual([]);
  });
  it('no toca el silencio del grupo', () => {
    expect(toggleKind({ muted: true, mutedKinds: [] }, 'settlement', false).muted).toBe(true);
  });
});
