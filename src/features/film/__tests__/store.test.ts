import { filmStore } from '../store';

it('se marca vista al empezar y recuerda cómo acabó, por cuenta', async () => {
  expect(await filmStore.isSeen('ana')).toBe(false);
  expect(await filmStore.outcome('ana')).toBe('none');
  await filmStore.markSeen('ana');
  expect(await filmStore.isSeen('ana')).toBe(true);
  expect(await filmStore.outcome('ana')).toBe('none');
  await filmStore.finish('ana', 'skipped');
  expect(await filmStore.isSeen('ana')).toBe(true);
  expect(await filmStore.outcome('ana')).toBe('skipped');
  expect(await filmStore.isSeen('bruno')).toBe(false);
  expect(await filmStore.outcome(undefined)).toBe('none');
});
