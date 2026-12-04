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
