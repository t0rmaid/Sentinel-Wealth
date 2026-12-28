import { afterEach, describe, expect, it, vi } from 'vitest';
import { MIN_BUSY_FEEDBACK_MS, withMinimumBusyDuration } from '../feedback';

describe('feedback minimo azioni quasi istantanee (v1.6.9)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('mantiene lo stato occupato per almeno MIN_BUSY_FEEDBACK_MS', async () => {
    vi.useFakeTimers();
    let done = false;
    const promise = withMinimumBusyDuration(async () => {
      done = true;
      return 'ok';
    }).then((value) => {
      expect(value).toBe('ok');
    });
    await Promise.resolve();
    expect(done).toBe(true);
    await vi.advanceTimersByTimeAsync(MIN_BUSY_FEEDBACK_MS - 10);
    let settled = false;
    void promise.then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(20);
    await promise;
  });

  it('non aggiunge attese se il lavoro supera già la durata minima', async () => {
    vi.useFakeTimers();
    let finished = false;
    const promise = withMinimumBusyDuration(async () => {
      await new Promise((resolve) => globalThis.setTimeout(resolve, MIN_BUSY_FEEDBACK_MS + 50));
      return 42;
    }).then((value) => {
      expect(value).toBe(42);
      finished = true;
    });
    await vi.advanceTimersByTimeAsync(MIN_BUSY_FEEDBACK_MS + 50);
    await promise;
    expect(finished).toBe(true);
  });

  it('propaga gli errori senza ingoiarli', async () => {
    vi.useFakeTimers();
    const promise = withMinimumBusyDuration(async () => {
      throw new Error('boom');
    });
    const expectation = expect(promise).rejects.toThrow('boom');
    await vi.advanceTimersByTimeAsync(MIN_BUSY_FEEDBACK_MS);
    await expectation;
  });
});
