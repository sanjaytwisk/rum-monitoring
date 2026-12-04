// Times the M1 Chart query (p75 per Metric over time for one Site) on the loaded tables,
// with and without FINAL, first on the unmerged data, then after OPTIMIZE ... FINAL.
import { execSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import type { ClickHouse, Row } from "./clickhouse.ts";
import type { Config } from "./config.ts";

export const metrics = ["lcp", "inp", "cls", "fcp", "ttfb"] as const;
export type Metric = (typeof metrics)[number];

export const periods = [
  { name: "2 days", days: 2, bucket: "toStartOfHour" },
  { name: "7 days", days: 7, bucket: "toStartOfDay" },
  { name: "90 days", days: 90, bucket: "toStartOfDay" },
] as const;
export type PeriodName = (typeof periods)[number]["name"];

export const modes = ["FINAL", "no FINAL"] as const;
export type Mode = (typeof modes)[number];
export type State = "unmerged" | "merged";

export type QueryStats = {
  readonly wallMs: number;
  readonly serverMs: number;
  readonly readRows: number;
  readonly readBytes: number;
  readonly memoryBytes: number;
};

export type Point = {
  readonly intervalStart: string;
  readonly p75: number | null;
  readonly pageViews: number;
};

export type Measurement = {
  readonly state: State;
  readonly table: string;
  readonly mode: Mode;
  readonly period: PeriodName;
  /** Five Metric queries at once after dropping caches: the dashboard's first load, cold. */
  readonly coldParallelMs: number;
  readonly coldOsCacheDropped: boolean;
  /** Five Metric queries at once, warm caches, one entry per run. */
  readonly parallelMs: ReadonlyArray<number>;
  /** Each Metric query on its own, warm caches, one entry per run. */
  readonly perMetric: Readonly<Record<Metric, ReadonlyArray<QueryStats>>>;
  readonly series: Readonly<Record<Metric, ReadonlyArray<Point>>>;
};

export type TableStats = {
  readonly state: State;
  readonly table: string;
  readonly rows: number;
  readonly pageViews: number;
  readonly site1PageViews: number;
  readonly activeParts: number;
  readonly partitions: number;
  readonly bytesOnDisk: number;
  readonly compressedBytes: number;
  readonly uncompressedBytes: number;
  readonly optimizeSeconds: number | null;
};

export type BenchResult = {
  readonly anchorMs: number;
  readonly tables: ReadonlyArray<TableStats>;
  readonly measurements: ReadonlyArray<Measurement>;
};

const site1 = "00000000-0000-4000-8000-000000000001";
const num = (row: Row | undefined, key: string): number =>
  Number(row?.[key] ?? Number.NaN);
const median = (values: ReadonlyArray<number>): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] ?? Number.NaN)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
};
export { median };

let queryCounter = 0;
const nextQueryId = (): string =>
  `spike-${process.pid}-${Date.now()}-${queryCounter++}`;

const dropCaches = async (ch: ClickHouse): Promise<boolean> => {
  let osCacheDropped = false;
  try {
    execSync("sync");
    execSync("echo 3 > /proc/sys/vm/drop_caches", { stdio: "ignore" });
    osCacheDropped = true;
  } catch {
    // Needs root on the host; without it only ClickHouse's own caches are dropped.
  }
  for (const cache of [
    "MARK CACHE",
    "UNCOMPRESSED CACHE",
    "QUERY CACHE",
    "PAGE CACHE",
    "PRIMARY INDEX CACHE",
  ]) {
    await ch.exec(`SYSTEM DROP ${cache}`).catch(() => undefined);
  }
  return osCacheDropped;
};

export const bench = async (
  ch: ClickHouse,
  config: Config,
  outFile: string,
): Promise<BenchResult> => {
  const anchorRows = await ch.rows(
    "SELECT value FROM bench_run WHERE key = 'anchor_ms'",
  );
  const anchorMs = num(anchorRows[0], "value");
  if (!Number.isFinite(anchorMs))
    throw new Error("No bench_run.anchor_ms: run `load` first.");
  const template = await readFile(
    new URL("../sql/p75-time-series.sql", import.meta.url),
    "utf8",
  );

  const tables: Array<TableStats> = [];
  const measurements: Array<Measurement> = [];
  const save = (): Promise<void> =>
    writeFile(
      outFile,
      JSON.stringify({ anchorMs, tables, measurements }, null, 2),
    );

  const runQuery = async (
    table: string,
    mode: Mode,
    period: (typeof periods)[number],
    metric: Metric,
  ) => {
    const sql = template
      .replaceAll("__FINAL__", mode === "FINAL" ? "FINAL" : "")
      .replaceAll("__BUCKET__", period.bucket);
    const queryId = nextQueryId();
    const started = performance.now();
    const rows = await ch.rows(sql, {
      queryId,
      params: {
        tz: config.siteTimeZone,
        metric,
        table,
        site: site1,
        from: new Date(anchorMs - period.days * 86_400_000)
          .toISOString()
          .replace("T", " ")
          .replace("Z", ""),
        to: new Date(anchorMs + 60_000)
          .toISOString()
          .replace("T", " ")
          .replace("Z", ""),
      },
      settings: { use_query_cache: 0 },
    });
    const wallMs = performance.now() - started;
    const series = rows.map((row) => ({
      intervalStart: String(row["interval_start"]),
      p75: row["p75"] === null ? null : num(row, "p75"),
      pageViews: num(row, "page_views"),
    }));
    return { queryId, wallMs, series };
  };

  const serverStats = async (
    queryIds: ReadonlyArray<string>,
  ): Promise<ReadonlyMap<string, Row>> => {
    await ch.exec("SYSTEM FLUSH LOGS");
    const rows = await ch.rows(
      `SELECT query_id, query_duration_ms, read_rows, read_bytes, memory_usage
       FROM system.query_log WHERE type = 'QueryFinish' AND query_id IN {ids:Array(String)}`,
      { params: { ids: `[${queryIds.map((id) => `'${id}'`).join(",")}]` } },
    );
    return new Map(rows.map((row) => [String(row["query_id"]), row]));
  };

  const parallel = async (
    table: string,
    mode: Mode,
    period: (typeof periods)[number],
  ): Promise<number> => {
    const started = performance.now();
    await Promise.all(
      metrics.map((metric) => runQuery(table, mode, period, metric)),
    );
    return performance.now() - started;
  };

  const measureState = async (state: State) => {
    for (const table of config.tables) {
      for (const mode of modes) {
        for (const period of periods) {
          const coldOsCacheDropped = await dropCaches(ch);
          const coldParallelMs = await parallel(table, mode, period);
          await parallel(table, mode, period); // warm-up
          const parallelMs: Array<number> = [];
          for (let run = 0; run < config.runs; run++)
            parallelMs.push(await parallel(table, mode, period));

          const perMetric: Partial<Record<Metric, ReadonlyArray<QueryStats>>> =
            {};
          const series: Partial<Record<Metric, ReadonlyArray<Point>>> = {};
          for (const metric of metrics) {
            const runs: Array<{ queryId: string; wallMs: number }> = [];
            for (let run = 0; run < config.runs; run++) {
              const result = await runQuery(table, mode, period, metric);
              runs.push(result);
              series[metric] = result.series;
            }
            const stats = await serverStats(runs.map((run) => run.queryId));
            perMetric[metric] = runs.map((run) => {
              const row = stats.get(run.queryId);
              return {
                wallMs: run.wallMs,
                serverMs: num(row, "query_duration_ms"),
                readRows: num(row, "read_rows"),
                readBytes: num(row, "read_bytes"),
                memoryBytes: num(row, "memory_usage"),
              };
            });
          }
          measurements.push({
            state,
            table,
            mode,
            period: period.name,
            coldParallelMs,
            coldOsCacheDropped,
            parallelMs,
            perMetric: complete(perMetric),
            series: complete(series),
          });
          const warm = median(parallelMs).toFixed(0);
          console.log(
            `${state} ${table} ${mode} ${period.name}: first load cold ${coldParallelMs.toFixed(0)} ms, warm ${warm} ms`,
          );
          await save();
        }
      }
    }
  };

  const tableStats = async (
    state: State,
    optimizeSeconds: ReadonlyMap<string, number>,
  ) => {
    for (const table of config.tables) {
      const parts = await ch.rows(
        `SELECT sum(rows) AS rows, count() AS parts, uniqExact(partition) AS partitions, sum(bytes_on_disk) AS bytes,
                sum(data_compressed_bytes) AS compressed, sum(data_uncompressed_bytes) AS uncompressed
         FROM system.parts WHERE database = currentDatabase() AND table = {table:String} AND active`,
        { params: { table } },
      );
      const counts = await ch.rows(
        `SELECT count() AS page_views, countIf(site = {site:UUID}) AS site1 FROM {table:Identifier} FINAL`,
        { params: { table, site: site1 } },
      );
      tables.push({
        state,
        table,
        rows: num(parts[0], "rows"),
        pageViews: num(counts[0], "page_views"),
        site1PageViews: num(counts[0], "site1"),
        activeParts: num(parts[0], "parts"),
        partitions: num(parts[0], "partitions"),
        bytesOnDisk: num(parts[0], "bytes"),
        compressedBytes: num(parts[0], "compressed"),
        uncompressedBytes: num(parts[0], "uncompressed"),
        optimizeSeconds: optimizeSeconds.get(table) ?? null,
      });
    }
    await save();
  };

  await tableStats("unmerged", new Map());
  await measureState("unmerged");

  const optimizeSeconds = new Map<string, number>();
  for (const table of config.tables) {
    await ch.exec(`SYSTEM START MERGES ${table}`);
    const started = performance.now();
    console.log(`OPTIMIZE TABLE ${table} FINAL ...`);
    await ch.exec(`OPTIMIZE TABLE ${table} FINAL`, {
      settings: { optimize_throw_if_noop: 0 },
    });
    optimizeSeconds.set(table, (performance.now() - started) / 1000);
    console.log(`  took ${(optimizeSeconds.get(table) ?? 0).toFixed(0)} s`);
  }
  await tableStats("merged", optimizeSeconds);
  await measureState("merged");

  return { anchorMs, tables, measurements };
};

const complete = <T>(
  byMetric: Partial<Record<Metric, T>>,
): Record<Metric, T> => {
  const get = (metric: Metric): T => {
    const value = byMetric[metric];
    if (value === undefined) throw new Error(`missing ${metric}`);
    return value;
  };
  return {
    lcp: get("lcp"),
    inp: get("inp"),
    cls: get("cls"),
    fcp: get("fcp"),
    ttfb: get("ttfb"),
  };
};
