import type { Page } from "@playwright/test";

/**
 * Waits for the page's first contentful paint, as a visitor sees the page
 * before leaving it. Hiding a page before it paints rightly loses FCP and
 * LCP, and some engines finish `load` before the first paint.
 */
export const waitForPaint = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        if (!PerformanceObserver.supportedEntryTypes.includes("paint")) {
          resolve();
          return;
        }
        new PerformanceObserver(() => resolve()).observe({
          type: "paint",
          buffered: true,
        });
      }),
  );
