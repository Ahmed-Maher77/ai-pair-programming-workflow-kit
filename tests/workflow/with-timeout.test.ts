import { describe, expect, it } from 'vitest';
import { TimeoutError, withTimeout } from '../../scripts/workflow/with-timeout.js';

describe('withTimeout', () => {
  it('retries once on timeout and then fails with TimeoutError', async () => {
    let attempts = 0;
    const neverResolves = () => {
      attempts += 1;
      return new Promise<string>(() => {
        // intentionally never settles
      });
    };

    await expect(withTimeout(neverResolves, 20, 1)).rejects.toBeInstanceOf(TimeoutError);
    expect(attempts).toBe(2);
  });

  it('succeeds on retry if the second attempt finishes within timeout', async () => {
    let attempts = 0;
    const flaky = () => {
      attempts += 1;
      if (attempts === 1) {
        return new Promise<string>(() => {
          // first attempt hangs
        });
      }
      return Promise.resolve('ok');
    };

    const result = await withTimeout(flaky, 25, 1);
    expect(result).toBe('ok');
    expect(attempts).toBe(2);
  });

  it('does not retry non-timeout errors', async () => {
    let attempts = 0;
    const failing = async () => {
      attempts += 1;
      throw new Error('boom');
    };

    await expect(withTimeout(failing, 50, 1)).rejects.toThrow('boom');
    expect(attempts).toBe(1);
  });
});
