import type { Page } from "@playwright/test";

/** Every cookie and Web Storage entry the page can see. */
export const browserStorage = async (page: Page) => ({
  cookies: await page.context().cookies(),
  storage: await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
  })),
});
