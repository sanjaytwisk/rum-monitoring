// Benchmark settings, read from the environment so a rerun on the target VM needs no code change.
import { env } from "node:process";

export type Config = {
  /** Label for the results file, e.g. "ticket-50m". */
  readonly scenario: string;
  readonly clickhouseUrl: string;
  readonly database: string;
  /** Page Views to generate across all Sites. */
  readonly pageViews: number;
  /** How far back start times go. Kept under the 13-month TTL so no row expires during the run. */
  readonly spanDays: number;
  /** Cumulative share of Page Views per Site; Site 1 is the one queried. */
  readonly siteShares: ReadonlyArray<number>;
  /** Page Views per INSERT; each INSERT is one time slice, split into a seq = 1 and a seq >= 2 batch. */
  readonly chunkPageViews: number;
  /** Tables to load and query: the planned one, and optionally the monthly-partitioned variant. */
  readonly tables: ReadonlyArray<string>;
  /** Site time zone used for Interval buckets. */
  readonly siteTimeZone: string;
  /** Timed repetitions per query, after one warm-up. */
  readonly runs: number;
};

const number = (name: string, fallback: number): number => {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number(raw.replaceAll("_", ""));
  if (!Number.isFinite(parsed) || parsed <= 0)
    throw new Error(`${name} must be a positive number, got "${raw}"`);
  return parsed;
};

const list = (
  name: string,
  fallback: ReadonlyArray<string>,
): ReadonlyArray<string> => {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
};

const siteShares = (): ReadonlyArray<number> => {
  const shares = list("SITE_SHARES", [
    "0.40",
    "0.25",
    "0.15",
    "0.12",
    "0.08",
  ]).map(Number);
  const total = shares.reduce((sum, share) => sum + share, 0);
  if (
    shares.some((share) => !Number.isFinite(share) || share <= 0) ||
    Math.abs(total - 1) > 1e-6
  ) {
    throw new Error(
      `SITE_SHARES must be positive and add up to 1, got ${shares.join(",")}`,
    );
  }
  let cumulative = 0;
  return shares.map((share, index) => {
    cumulative += share;
    return index === shares.length - 1 ? 1 : Number(cumulative.toFixed(6));
  });
};

export const readConfig = (): Config => ({
  scenario: env["SCENARIO"] ?? "default",
  clickhouseUrl: env["CLICKHOUSE_URL"] ?? "http://bench:bench@127.0.0.1:8123",
  database: env["BENCH_DATABASE"] ?? "rum_spike",
  pageViews: number("PAGE_VIEWS", 50_000_000),
  spanDays: number("SPAN_DAYS", 388),
  siteShares: siteShares(),
  chunkPageViews: number("CHUNK_PAGE_VIEWS", 2_000_000),
  tables: list("TABLES", ["page_view", "page_view_monthly"]),
  siteTimeZone: env["SITE_TIME_ZONE"] ?? "Europe/Amsterdam",
  runs: number("RUNS", 5),
});
