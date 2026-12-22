import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { Film } from '../Film';
import { TIME } from '../timeline';

const mockTrack = jest.fn();
let mockMotion = true;
jest.mock('@/lib/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a) }));
jest.mock('@/lib/motion', () => ({ useMotionAllowed: () => mockMotion }));
jest.mock('../FilmVideo', () => ({ FilmVideo: () => null }));
jest.mock('../source', () => ({ loadFilm: () => Promise.reject(new Error('sin red')), releaseFilm: jest.fn() }));

const onDone = jest.fn();
const open = () =>
  render(
    <ThemeProvider>
      <Film name="Ana" onDone={onDone} />
    </ThemeProvider>,
  );
/** A pasos cortos: cada temporizador nace en un efecto, y los efectos solo corren entre `act` y `act`. */
async function wait(ms: number) {
  for (let left = ms; left > 0; left -= 50) await act(async () => void (await jest.advanceTimersByTimeAsync(50)));
}

beforeEach(() => {
  jest.useFakeTimers();
  mockTrack.mockClear();
  onDone.mockClear();
  mockMotion = true;
});
afterEach(() => jest.useRealTimers());

it('se puede saltar en el segundo 1 y anota el segundo, sin nombre ni nada personal', async () => {
  await open();
  await wait(1200);
  await fireEvent.press(screen.getByLabelText(t.film.skipLabel));
  await wait(1000);
  expect(onDone.mock.calls).toEqual([['skipped']]);
  expect(mockTrack).toHaveBeenLastCalledWith('intro_skipped', { film: 'footage', replay: false, second: '1' });
});

it('si el metraje no carga, cuenta lo mismo en nativo y llega sola al final', async () => {
  await open();
  await wait(TIME.greeting + TIME.zoom + 200);
  for (const { lines } of t.film.scenes) {
    expect(screen.getByLabelText(lines.join(' '))).toBeTruthy();
    await wait(TIME.scene);
  }
  await wait(TIME.end + 1000);
  expect(onDone.mock.calls).toEqual([['completed']]);
  expect(mockTrack).toHaveBeenLastCalledWith('intro_completed', { film: 'native', replay: false });
});

it('con movimiento reducido no avanza sola: manda la persona', async () => {
  mockMotion = false;
  await open();
  await wait(20000);
  expect(onDone).not.toHaveBeenCalled();
  for (let i = 0; i <= t.film.scenes.length; i++) await fireEvent.press(screen.getByLabelText(t.film.next));
  await fireEvent.press(screen.getByLabelText(t.film.start));
  await wait(1000);
  expect(onDone).toHaveBeenCalledTimes(1);
});
