import type { Beacon, PageViewId, SessionId } from "@rum/beacon";
import type { SiteId } from "@rum/site";
import { truncate } from "./truncate.ts";

// The longest a DNS hostname can be, and a path long enough for any real page.
const maxHostname = 253;
const maxPath = 2_048;

/** A row of the ClickHouse `page_view` table, as inserted. */
export interface PageViewRow {
  readonly site: SiteId;
  readonly page_view_id: PageViewId;
  readonly seq: number;
  /** Decimal epoch seconds: ClickHouse reads a JSON number as whole seconds. */
  readonly start_time: string;
  readonly hostname: string;
  readonly path: string;
  readonly navigation_type: string;
  readonly session_id: SessionId | null;
  readonly lcp: number | null;
  readonly inp: number | null;
  readonly cls: number | null;
  readonly fcp: number | null;
  readonly ttfb: number | null;
}

/** Exact text, not a float: `1796292000250` → `"1796292000.250"`. */
const decimalSeconds = (epochMs: number): string =>
  `${Math.floor(epochMs / 1000)}.${String(epochMs % 1000).padStart(3, "0")}`;

/** The row for a Beacon of this Site. */
export const pageViewRow = (site: SiteId, beacon: Beacon): PageViewRow => ({
  site,
  page_view_id: beacon.pageViewId,
  seq: beacon.seq,
  start_time: decimalSeconds(beacon.startTime),
  hostname: truncate(beacon.hostname, maxHostname),
  path: truncate(beacon.path, maxPath),
  navigation_type: beacon.navigationType,
  session_id: beacon.sessionId ?? null,
  lcp: beacon.lcp ?? null,
  inp: beacon.inp ?? null,
  cls: beacon.cls ?? null,
  fcp: beacon.fcp ?? null,
  ttfb: beacon.ttfb ?? null,
});
