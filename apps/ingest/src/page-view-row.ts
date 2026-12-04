import type { Beacon } from "@rum/beacon";

// Site keys are not resolved to Sites yet, so every row goes to this one
// placeholder Site. The ticket that gates ingest on known Sites replaces it.
const unresolvedSite = "00000000-0000-0000-0000-000000000000";

/** A row of the ClickHouse `page_view` table, as inserted. */
export interface PageViewRow {
  readonly site: string;
  readonly page_view_id: string;
  readonly seq: number;
  /** Decimal epoch seconds: ClickHouse reads a JSON number as whole seconds. */
  readonly start_time: string;
  readonly hostname: string;
  readonly path: string;
  readonly navigation_type: string;
  readonly lcp: number | null;
  readonly inp: number | null;
  readonly cls: number | null;
  readonly fcp: number | null;
  readonly ttfb: number | null;
}

export const pageViewRow = (beacon: Beacon): PageViewRow => ({
  site: unresolvedSite,
  page_view_id: beacon.pageViewId,
  seq: beacon.seq,
  start_time: `${Math.floor(beacon.startTime / 1000)}.${String(beacon.startTime % 1000).padStart(3, "0")}`,
  hostname: beacon.hostname,
  path: beacon.path,
  navigation_type: beacon.navigationType,
  lcp: beacon.lcp ?? null,
  inp: beacon.inp ?? null,
  cls: beacon.cls ?? null,
  fcp: beacon.fcp ?? null,
  ttfb: beacon.ttfb ?? null,
});
