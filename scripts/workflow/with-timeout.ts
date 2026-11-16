/**
 * Error thrown when an asynchronous operation exceeds its bounded timeout.
 */
export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`Operation timed out after ${ms}ms`);
    this.name = 'TimeoutError';
  }
}

/**
 * Runs an async operation with a bounded timeout and bounded retries on TimeoutError only.
 */
export async function withTimeout<T>(
  fn: () => Promise<T>,
  ms: number,
  retries = 1,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        fn(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new TimeoutError(ms)), ms);
        }),
      ]);
      return result;
    } catch (err) {
      lastError = err;
      if (!(err instanceof TimeoutError) || attempt === retries) {
        throw err;
      }
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }

  throw lastError;
}
