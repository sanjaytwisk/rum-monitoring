import { test as base } from "@playwright/test";
import { startFixtureSite } from "./fixture-site.ts";
import { startStubIngest, type StubIngest } from "./stub-ingest.ts";

interface Fixtures {
  /** A stub ingest endpoint recording the Beacons it receives. */
  readonly ingest: StubIngest;
  /** Starts a fixture Site sending to `ingestUrl`; returns its origin. */
  readonly startSite: (ingestUrl: string) => Promise<string>;
}

export const test = base.extend<Fixtures>({
  // Playwright requires a destructuring pattern for a fixture's first argument.
  // oxlint-disable-next-line no-empty-pattern
  ingest: async ({}, use) => {
    const ingest = await startStubIngest();
    await use(ingest);
    await ingest.close();
  },
  // oxlint-disable-next-line no-empty-pattern
  startSite: async ({}, use) => {
    const sites: Array<{ close: () => Promise<void> }> = [];
    await use(async (ingestUrl) => {
      const site = await startFixtureSite(ingestUrl);
      sites.push(site);
      return site.origin;
    });
    await Promise.all(sites.map((site) => site.close()));
  },
});
