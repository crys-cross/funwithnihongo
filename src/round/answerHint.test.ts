import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { HINT_MS, idleHint } from './answerHint.ts';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

test('the hint waits five full seconds', () => {
  const show = vi.fn();
  idleHint(show).restart();
  vi.advanceTimersByTime(HINT_MS - 1);
  expect(show).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(show.mock.calls).toEqual([[true]]);
});

test('typing, drawing or a new card starts the wait again, and hides a hint that is up', () => {
  const show = vi.fn();
  const hint = idleHint(show);
  hint.restart();
  for (let i = 0; i < 5; i++) { vi.advanceTimersByTime(HINT_MS - 1); hint.restart(); }
  expect(show).not.toHaveBeenCalled();
  vi.advanceTimersByTime(HINT_MS);
  hint.restart();
  expect(show.mock.calls).toEqual([[true], [false]]);
  vi.advanceTimersByTime(HINT_MS);
  expect(show).toHaveBeenLastCalledWith(true);
});

test('a pause, or a card already looked up, never gets a hint', () => {
  const show = vi.fn();
  const hint = idleHint(show);
  hint.restart();
  vi.advanceTimersByTime(HINT_MS - 1);
  hint.stop();
  vi.advanceTimersByTime(HINT_MS * 3);
  expect(show).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
