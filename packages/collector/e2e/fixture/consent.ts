import type { Page } from "@playwright/test";

/**
 * Calls the Collector's `consent()` on the page, as a Site's consent manager
 * does once the visitor answers.
 */
export const setConsent = (page: Page, granted: boolean) =>
  page.evaluate(
    `import("/collector.js").then(({ consent }) => consent(${String(granted)}))`,
  );
