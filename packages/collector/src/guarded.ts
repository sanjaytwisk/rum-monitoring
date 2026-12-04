/**
 * Wraps a function the browser or the host page calls into the Collector, so
 * that whatever goes wrong inside it never throws into the host page.
 * Monitoring must never break a Site.
 */
export const guarded =
  <Args extends ReadonlyArray<unknown>>(run: (...args: Args) => void) =>
  (...args: Args): void => {
    try {
      run(...args);
    } catch {
      // Dropped on purpose: a lost Beacon is better than a broken page.
    }
  };
