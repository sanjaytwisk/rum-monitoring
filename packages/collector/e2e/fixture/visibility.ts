import type { Page } from "@playwright/test";

/**
 * Makes the page report itself hidden or visible and fires
 * `visibilitychange`, as switching tabs does. Headless browsers never hide a
 * page on their own.
 */
export const setVisibility = (page: Page, state: "hidden" | "visible") =>
  page.evaluate((visibilityState) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibilityState,
    });
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => visibilityState === "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);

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
