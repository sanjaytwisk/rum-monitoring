import type { Page } from "@playwright/test";

/** The `_rum_s` cookie as the browser holds it, if there is one. */
export const sessionCookie = async (page: Page) =>
  (await page.context().cookies()).find((cookie) => cookie.name === "_rum_s");
