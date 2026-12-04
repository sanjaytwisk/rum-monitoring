// Creates the Page View tables and fills them with synthetic Beacons, leaving every table unmerged:
// merges are stopped before the first INSERT and stay stopped until the benchmark optimizes.
import { readFile } from "node:fs/promises";
import { statements, type ClickHouse } from "./clickhouse.ts";
import type { Config } from "./config.ts";

const sqlDir = new URL("../sql/", import.meta.url);
const readSql = (name: string): Promise<string> =>
  readFile(new URL(name, sqlDir), "utf8");

const tableDdl: Readonly<Record<string, string>> = {
  page_view: "page-view-planned.sql",
  page_view_monthly: "page-view-monthly.sql",
};

export type LoadResult = {
  readonly anchorMs: number;
  readonly seconds: number;
};

export const load = async (
  ch: ClickHouse,
  config: Config,
): Promise<LoadResult> => {
  await ch.exec(`DROP DATABASE IF EXISTS ${config.database} SYNC`, {
    database: "default",
  });
  await ch.exec(`CREATE DATABASE ${config.database}`, { database: "default" });
  for (const statement of statements(await readSql("functions.sql")))
    await ch.exec(statement);
  for (const table of config.tables) {
    const ddl = tableDdl[table];
    if (ddl === undefined)
      throw new Error(
        `Unknown table "${table}"; expected one of ${Object.keys(tableDdl).join(", ")}`,
      );
    for (const statement of statements(await readSql(ddl)))
      await ch.exec(statement);
    await ch.exec(`SYSTEM STOP MERGES ${table}`);
  }
  await ch.exec(
    "CREATE TABLE bench_run (key String, value String) ENGINE = MergeTree ORDER BY key",
  );

  // The newest start time sits one minute before the load starts, so "last 7 days" ends at real "now".
  const anchorMs = Math.floor(Date.now() / 60_000) * 60_000 - 60_000;
  const spanMs = config.spanDays * 86_400_000;
  const generate = await readSql("generate-beacons.sql");
  const started = performance.now();

  for (
    let first = 0;
    first < config.pageViews;
    first += config.chunkPageViews
  ) {
    const count = Math.min(config.chunkPageViews, config.pageViews - first);
    for (const table of config.tables) {
      // Two INSERTs per slice: first Beacons, then the later ones, so duplicates sit in separate parts.
      for (const [seqFrom, seqTo] of [
        [1, 1],
        [2, 255],
      ] as const) {
        await ch.exec(generate, {
          params: {
            table,
            anchor_ms: anchorMs,
            span_ms: spanMs,
            total: config.pageViews,
            first,
            count,
            seq_from: seqFrom,
            seq_to: seqTo,
            site_shares: `[${config.siteShares.join(",")}]`,
          },
          settings: { optimize_on_insert: 0 },
        });
      }
    }
    const done = first + count;
    const elapsed = (performance.now() - started) / 1000;
    process.stdout.write(
      `\rloaded ${(done / 1e6).toFixed(1)}M / ${(config.pageViews / 1e6).toFixed(1)}M Page Views (${elapsed.toFixed(0)} s)`,
    );
  }
  process.stdout.write("\n");

  const seconds = (performance.now() - started) / 1000;
  const meta: Readonly<Record<string, string>> = {
    anchor_ms: String(anchorMs),
    page_views: String(config.pageViews),
    span_days: String(config.spanDays),
    site_shares: config.siteShares.join(","),
    load_seconds: seconds.toFixed(1),
  };
  const values = Object.entries(meta)
    .map(([key, value]) => `('${key}', '${value}')`)
    .join(", ");
  await ch.exec(`INSERT INTO bench_run VALUES ${values}`);
  return { anchorMs, seconds };
};
