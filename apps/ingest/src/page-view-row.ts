import type { Beacon, PageViewId, SessionId } from "@rum/beacon";
import type { SiteId } from "@rum/site";
import { Option } from "effect";
import { pagePath } from "./page-path.ts";
import { truncate } from "./truncate.ts";

// The longest a DNS hostname can be.
const maxHostname = 253;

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

/**
 * What ingest knows about the visitor from the request rather than the Beacon:
 * all it keeps of the User-Agent and IP address. An unknown value is stored
 * as an empty string.
 */
export interface Visitor {
  readonly browser: string;
  readonly os: string;
  readonly deviceType: string;
  /** ISO 3166-1 alpha-2, from GeoIP. */
  readonly country: Option.Option<string>;
}

/** The row for a Beacon of this Site. */
export const pageViewRow = (
  site: SiteId,
  beacon: Beacon,
  visitor: Visitor,
): PageViewRow => ({
  site,
  page_view_id: beacon.pageViewId,
  seq: beacon.seq,
  start_time: decimalSeconds(beacon.startTime),
  hostname: truncate(beacon.hostname, maxHostname),
  path: pagePath(beacon.path),
  navigation_type: beacon.navigationType,
  browser: visitor.browser,
  os: visitor.os,
  device_type: visitor.deviceType,
  country: Option.getOrElse(visitor.country, () => ""),
  session_id: beacon.sessionId ?? null,
  lcp: beacon.lcp ?? null,
  inp: beacon.inp ?? null,
  cls: beacon.cls ?? null,
  fcp: beacon.fcp ?? null,
  ttfb: beacon.ttfb ?? null,
});
