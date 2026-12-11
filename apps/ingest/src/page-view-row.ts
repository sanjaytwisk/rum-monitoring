import type { Beacon, PageViewId } from "@rum/beacon";
import type { SiteId } from "@rum/site";
import { redactEmails } from "./redact-emails.ts";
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
  readonly browser: string;
  readonly os: string;
  readonly device_type: string;
  readonly country: string;
  readonly lcp: number | null;
  readonly inp: number | null;
  readonly cls: number | null;
  readonly fcp: number | null;
  readonly ttfb: number | null;
}

/** Exact text, not a float: `1796292000250` → `"1796292000.250"`. */
const decimalSeconds = (epochMs: number): string =>
  `${Math.floor(epochMs / 1000)}.${String(epochMs % 1000).padStart(3, "0")}`;

/** The Dimensions ingest derives from the request rather than the Beacon. */
export type RequestDimensions = Pick<
  PageViewRow,
  "browser" | "os" | "device_type" | "country"
>;

/**
 * The path, kept, without anything from a `?` or `#` on: the Collector strips
 * the query string, and ingest discards one that gets through (ADR 0003).
 */
const withoutQuery = (path: string): string => path.replace(/[?#].*$/s, "");

/** The row for a Beacon of this Site. */
export const pageViewRow = (
  site: SiteId,
  beacon: Beacon,
  dimensions: RequestDimensions,
): PageViewRow => ({
  site,
  page_view_id: beacon.pageViewId,
  seq: beacon.seq,
  start_time: decimalSeconds(beacon.startTime),
  hostname: truncate(beacon.hostname, maxHostname),
  // Redacted before trimming, so that trimming can't cut an address short of
  // what the pattern recognises.
  path: truncate(redactEmails(withoutQuery(beacon.path)), maxPath),
  navigation_type: beacon.navigationType,
  ...dimensions,
  lcp: beacon.lcp ?? null,
  inp: beacon.inp ?? null,
  cls: beacon.cls ?? null,
  fcp: beacon.fcp ?? null,
  ttfb: beacon.ttfb ?? null,
});
