# Storage spike: FINAL + quantileDD at about 50M Page Views

A rerunnable benchmark for issue #36. It checks the storage model of [ADR 0004](../../docs/adr/0004-cumulative-beacons-replacing-merge-tree.md) (one row per Beacon in a `ReplacingMergeTree(seq)` sorted by `(site, start date, page_view_id)`, read with `FINAL`) and [ADR 0005](../../docs/adr/0005-raw-inputs-interpreted-at-query-time.md) (p75 computed from raw rows with `quantileDD`) before anything is built on it.

This folder is a throwaway spike, not part of the pnpm workspace: it has no dependencies and no tests. The findings are in [RESULTS.md](RESULTS.md).

## What it does

1. **Load** (`node src/main.ts load`)
   - Creates the database `rum_spike` with two tables:
     - `page_view` ([sql/page-view-planned.sql](sql/page-view-planned.sql)): the table exactly as the ADRs and spec #23 plan it, with no partition key.
     - `page_view_monthly` ([sql/page-view-monthly.sql](sql/page-view-monthly.sql)): the same table with `PARTITION BY toYYYYMM(start_date)`, for comparison.
   - Stops merges on both, then generates synthetic Beacons inside ClickHouse ([sql/generate-beacons.sql](sql/generate-beacons.sql)), in time-ordered slices of `CHUNK_PAGE_VIEWS` Page Views. Each slice is two INSERTs, the first Beacons and then the later ones, with `optimize_on_insert = 0`, so every Page View with several Beacons has duplicate rows spread over separate parts. Generation is deterministic: the same settings give the same rows.
2. **Bench** (`node src/main.ts bench`)
   - Runs the M1 Chart query ([sql/p75-time-series.sql](sql/p75-time-series.sql)) for Site 1: p75 per Metric (LCP, INP, CLS, FCP, TTFB), Hard Navigations only, bucketed in the Site's time zone. The Periods are 2 days (hourly Interval), 7 days and 90 days (daily Interval), all ending now.
   - For each table, with and without `FINAL`, it measures:
     - the dashboard's first load: all five Metric queries at once, once cold (OS page cache and ClickHouse caches dropped) and `RUNS` times warm;
     - each Metric query on its own, `RUNS` times warm, with server time, rows and bytes read, and peak memory from `system.query_log`.
   - It does this on the unmerged data, then runs `OPTIMIZE TABLE … FINAL` (timed) and does it again on the merged data.
   - It writes `results/<SCENARIO>.json` (every number) and `results/<SCENARIO>.md` (tables).

`node src/main.ts all` does both. `node src/main.ts report` rebuilds the Markdown from the JSON.

## Synthetic data

| What                  | Distribution                                                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Sites                 | 5 Sites with 40 / 25 / 15 / 12 / 8 % of Page Views (`SITE_SHARES`). Queries read Site 1, the biggest.                                         |
| Start times           | Spread evenly over the last `SPAN_DAYS` (388 by default: 13 months minus a week, so nothing expires mid-run).                                 |
| Beacons per Page View | 1 (35 %), 2 (35 %), 3 (20 %), 4 (10 %), with `seq` 1, 2, 3, 4. Mean 2.05.                                                                     |
| TTFB                  | log-normal, median 350 ms, σ 0.8                                                                                                              |
| FCP                   | TTFB + log-normal (median 800 ms, σ 0.6)                                                                                                      |
| LCP                   | FCP + log-normal (median 450 ms, σ 0.9); missing for half of Safari                                                                           |
| INP                   | log-normal, median 110 ms, σ 0.9; missing on 35 % (no interaction) and wherever LCP is                                                        |
| CLS                   | 0 on 55 %, otherwise log-normal (median 0.03, σ 1.3), capped at 5                                                                             |
| Earlier Beacons       | No INP on `seq = 1`, 70 % of the final INP on later ones; CLS grows towards the final value                                                   |
| Navigation Type       | 80 % navigate, 6 % reload, 4 % back_forward (Hard Navigations: 90 %); 10 % bfcache, prerender or soft                                         |
| Dimensions            | hostname (2 per Site), path (Zipf-like, ~20k per Site), device type, OS, browser, country (20, skewed to NL/DE/BE), Session on 40 % (consent) |

The resulting p75s are about LCP 2.6 s, INP 200 ms, CLS 0.025, FCP 1.8 s and TTFB 600 ms: a plausible e-commerce Site.

## Running it

Needs Docker with Compose, and Node 22.18 or later (it runs the TypeScript directly; no install step).

```sh
cd bench/storage-spike
docker compose up -d                       # ClickHouse 26.8.54.12 (LTS) on 127.0.0.1:8123
node src/main.ts all                       # ~50M Page Views; see RESULTS.md for timings
docker compose down -v                     # remove the container and its data
```

To drop the OS page cache before each cold run the script needs root on the host (`sudo node src/main.ts all`). Without it, cold runs only drop ClickHouse's own caches, and the report says so.

### Settings (environment variables)

| Variable                     | Default                             | Meaning                                                              |
| ---------------------------- | ----------------------------------- | -------------------------------------------------------------------- |
| `SCENARIO`                   | `default`                           | Name of the results files                                            |
| `PAGE_VIEWS`                 | `50000000`                          | Page Views across all Sites                                          |
| `SPAN_DAYS`                  | `388`                               | Days of start times, ending now. Keep it under 13 months.            |
| `SITE_SHARES`                | `0.40,0.25,0.15,0.12,0.08`          | Share of Page Views per Site; must add up to 1                       |
| `CHUNK_PAGE_VIEWS`           | `2000000`                           | Page Views per INSERT slice                                          |
| `TABLES`                     | `page_view,page_view_monthly`       | Tables to load and query                                             |
| `SITE_TIME_ZONE`             | `Europe/Amsterdam`                  | Time zone for Interval buckets                                       |
| `RUNS`                       | `5`                                 | Timed runs per query, after one warm-up                              |
| `CLICKHOUSE_URL`             | `http://bench:bench@127.0.0.1:8123` | ClickHouse HTTP endpoint with credentials                            |
| `BENCH_DATABASE`             | `rum_spike`                         | Database to (re)create. **It is dropped at the start of `load`.**    |
| `CLICKHOUSE_VERSION`         | `26.8.54.12`                        | Image tag for `compose.yaml`                                         |
| `BENCH_CPUS`, `BENCH_MEMORY` | unlimited                           | Caps for the container, e.g. `4` and `16g`, to emulate the target VM |

Examples:

```sh
# The expected volume: 5M Page Views a month for 13 months, all on one Site
SCENARIO=5m-month-one-site PAGE_VIEWS=64000000 SPAN_DAYS=388 SITE_SHARES=1 node src/main.ts all

# The ticket's scenario: ~50M Page Views over 13 months
SCENARIO=ticket-50m node src/main.ts all

# ADR 0011's volume (~50M Page Views a month), all on one Site, 4 months, planned table only
SCENARIO=adr0011-one-site PAGE_VIEWS=200000000 SPAN_DAYS=120 SITE_SHARES=1 TABLES=page_view RUNS=3 node src/main.ts all

# The same with monthly partitions (run separately: both tables at once need ~55 GiB of free disk)
SCENARIO=adr0011-one-site-monthly PAGE_VIEWS=200000000 SPAN_DAYS=120 SITE_SHARES=1 TABLES=page_view_monthly RUNS=3 node src/main.ts all
```

Disk: about 55 bytes per Beacon row unmerged, so ~5.5 GiB per table for the 50M scenario, and ~21 GiB for the 200M one. `OPTIMIZE … FINAL` needs room for one extra copy of the merged table while it runs.

The ClickHouse docs recommend raising the `nofile` ulimit for the server. `compose.yaml` leaves it at Docker's default because some sandboxes refuse it; add `ulimits: { nofile: 262144 }` on the real VM if ClickHouse warns about it.
