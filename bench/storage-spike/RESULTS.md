# Storage spike results (issue #36)

**Verdict (provisional, because this didn't run on the target VM):** the storage model in ADR 0004 and ADR 0005 holds at the expected volume, so neither ADR is amended. The expected volume is about 3M Page Views a month today (from the current SpeedCurve instance), sized at **5M a month** for margin. At that volume, all on one Site, every query is inside the budget below. Reading with `FINAL` costs nothing once data is merged. The 7-day dashboard first load is about 95 ms, and about 320 ms in the worst case where nothing has merged. A 90-day Chart takes about 1 s. No rollups are needed.

The runs at higher volumes (50M Page Views a month, from ADR 0011) are kept as a ceiling: they show where raw-row queries stop meeting the budget and rollups would be needed.

Raw numbers: [results/5m-month-one-site.md](results/5m-month-one-site.md), [results/ticket-50m.md](results/ticket-50m.md), [results/adr0011-one-site.md](results/adr0011-one-site.md), [results/adr0011-one-site-monthly.md](results/adr0011-one-site-monthly.md), each with its `.json`. How the data is generated, and how to rerun everything: [README.md](README.md).

## Hardware: two machines, neither is the target VM

|            | `5m-month-one-site`                                                                      | The other three scenarios                                         | Target VM (ADR 0011)             |
| ---------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------- |
| CPU        | Apple M1 Pro; ClickHouse capped at 4 CPUs (`BENCH_CPUS=4`)                               | 4 vCPU, Intel Xeon @ 2.10 GHz (cloud VM, 1 thread per core)       | 4–8 vCPU (e.g. Hetzner Cloud)    |
| RAM        | 7.7 GiB (the Docker Desktop VM)                                                          | 15.7 GiB                                                          | 16 GB                            |
| Disk       | the Docker Desktop VM's disk on the Mac's SSD                                            | virtio block device (`vda`, reported as rotational; type unknown) | local NVMe on most Hetzner plans |
| Cold runs  | ClickHouse caches dropped; OS page cache **not** dropped (it lives in Docker's Linux VM) | OS page cache and ClickHouse caches dropped                       | –                                |
| ClickHouse | 26.8.54.12 (LTS) in Docker, default settings                                             | same, no CPU or memory caps                                       | pinned version in Compose        |

Both are close to the **small end** of the target range. The M1 Pro's cores are faster than typical cloud vCPUs: per million Hard Navigation Page Views, its merged queries took about 75 ms against 80–110 ms on the Xeon. So expect the `5m-month-one-site` numbers to come out up to about 1.5× slower on a 4 vCPU cloud VM. That factor is an **estimate**. Nothing was measured on 8 vCPU.

## Scenarios that were run

| Scenario                                                          | Page Views | Span                              | Sites                      | Beacon rows (unmerged) | On disk unmerged → merged   |          Load time |
| ----------------------------------------------------------------- | ---------: | --------------------------------- | -------------------------- | ---------------------: | --------------------------- | -----------------: |
| **`5m-month-one-site`: the expected 5M a month, all on one Site** |      64.0M | 388 days (13 months minus a week) | 1                          |                 131.2M | 6.5 GiB → 3.6 GiB per table | 248 s, both tables |
| `ticket-50m`: the ticket's ~50M                                   |      50.0M | 388 days                          | 5; Site 1 has 40 % (20.0M) |                 102.5M | 5.1 GiB → 2.8 GiB per table | 221 s, both tables |
| `adr0011-one-site`: ADR 0011's ~50M **a month**, all on one Site  |     200.0M | 120 days                          | 1                          |                 410.0M | 20.3 GiB → 11.7 GiB         |              410 s |
| `adr0011-one-site-monthly`: same, monthly partitions              |     200.0M | 120 days                          | 1                          |                 410.0M | 20.3 GiB → 11.3 GiB         |              408 s |

All of these are real runs; none of the row counts or sizes are extrapolated. Each Page View has 1–4 Beacons (2.05 on average), and every Beacon is its own row until merged. About 53 bytes per row on disk unmerged, and about 60 bytes per merged row (each merged row holds a whole Page View).

**"Unmerged"** means merges were stopped for the whole load: every Page View with more than one Beacon has duplicate rows, across the whole span, in 100–400 parts. That is the worst case. In production only the last minutes to hours would look like this, because background merges collapse a Page View's Beacons soon after they arrive. **"Merged"** means after `OPTIMIZE TABLE … FINAL`. Real data sits between the two, much closer to "merged".

## Latency budget for the dashboard's first load (proposed)

The M1 Site page loads five Charts at once (one per Metric, 7-day Period, daily Interval, Hard Navigations, Site time zone), and they stream in as each finishes. Proposed budget, measured on the target VM as the wall time until **all five** queries have returned:

| What                                                            |         Warm | Cold (caches dropped) |
| --------------------------------------------------------------- | -----------: | --------------------: |
| **Dashboard first load: five 7-day Metric queries in parallel** | **≤ 500 ms** |                 ≤ 1 s |
| One 7-day Metric query alone                                    |     ≤ 250 ms |                     – |
| A 90-day Chart (not on first load; a Period the User picks)     |        ≤ 3 s |                     – |

The warm 500 ms leaves room for TanStack Start's server render, the network and ECharts, so that the page feels instant after sign-in. The 90-day budget is looser because it is an explicit choice by the User, and it is the Period that decides whether rollups are needed.

## Results

"First load" means five Metric queries in parallel (wall ms); "one query" is the median server time of a single Metric query, warm.

### Expected volume: 5M Page Views a month for 13 months, all on one Site

Site 1 has 296k Hard Navigation Page Views in the last 2 days, 1.0M in 7 days and 13.4M in 90 days. On the M1 Pro, capped at 4 CPUs.

| State    | Table   | Mode     | 2 d first load cold / warm | 7 d first load cold / warm | 90 d first load cold / warm | 7 d one query | 90 d one query | Peak memory, one query |
| -------- | ------- | -------- | -------------------------: | -------------------------: | --------------------------: | ------------: | -------------: | ---------------------: |
| unmerged | planned | FINAL    |                   85 / 119 |              307 / **322** |                 4201 / 4038 |         58–63 |        645–661 |                140 MiB |
| unmerged | planned | no FINAL |                    49 / 85 |                  172 / 207 |                 2496 / 2473 |         39–41 |        417–433 |                  8 MiB |
| unmerged | monthly | FINAL    |                  101 / 113 |                  316 / 314 |                 4136 / 4112 |         61–62 |        659–676 |                142 MiB |
| unmerged | monthly | no FINAL |                    46 / 82 |                  174 / 210 |                 2506 / 2583 |         47–50 |        417–437 |                  8 MiB |
| merged   | planned | FINAL    |                    43 / 32 |                82 / **94** |              1081 / **975** |         17–18 |        153–160 |                  8 MiB |
| merged   | planned | no FINAL |                    34 / 33 |                   60 / 104 |                 1244 / 1215 |         21–22 |        204–215 |                  8 MiB |
| merged   | monthly | FINAL    |                    32 / 26 |                    49 / 96 |                 1082 / 1049 |         23–24 |        155–164 |                  8 MiB |
| merged   | monthly | no FINAL |                    38 / 33 |                  110 / 104 |                 1214 / 1254 |         29–31 |        209–217 |                  8 MiB |

At this volume monthly partitions make no measurable difference to reads, merged or unmerged. `OPTIMIZE … FINAL` took 71 s on the planned table and 44 s on the monthly one, and both merged completely.

### Ticket scenario: 50M Page Views, Site 1 = 20M over 13 months

Site 1 has 93k Hard Navigation Page Views in the last 2 days, 324k in 7 days and 4.2M in 90 days. On the Xeon sandbox.

| State    | Table   | Mode     | 7 d first load cold / warm | 90 d first load cold / warm | 7 d one query | 90 d one query |
| -------- | ------- | -------- | -------------------------: | --------------------------: | ------------: | -------------: |
| unmerged | planned | FINAL    |              693 / **581** |                 3003 / 2618 |       153–181 |        538–576 |
| unmerged | planned | no FINAL |                   145 / 89 |                   856 / 752 |         34–41 |        155–170 |
| unmerged | monthly | FINAL    |              235 / **214** |                 2005 / 1912 |         40–54 |        360–389 |
| unmerged | monthly | no FINAL |                    98 / 76 |                   841 / 675 |         23–32 |        140–171 |
| merged   | planned | FINAL    |                67 / **59** |                   464 / 336 |         16–22 |         74–102 |
| merged   | planned | no FINAL |                    78 / 58 |                   406 / 361 |         22–24 |          84–91 |
| merged   | monthly | FINAL    |                    76 / 56 |                   419 / 384 |         20–26 |         70–102 |
| merged   | monthly | no FINAL |                    87 / 64 |                   477 / 385 |         27–29 |          83–96 |

2-day hourly first load: 26–58 ms merged, 330–652 ms unmerged planned, 85–98 ms unmerged monthly. `OPTIMIZE … FINAL` took 90 s on the planned table and 51 s on the monthly one.

### Ceiling: ADR 0011's volume, 200M Page Views over 120 days, all on one Site

Site 1 has 3.0M Hard Navigation Page Views in the last 2 days, 10.5M in 7 days and 135M in 90 days. On the Xeon sandbox.

| State    | Table   | Mode     | 2 d first load cold / warm | 7 d first load cold / warm | 90 d first load cold / warm | 7 d one query | 90 d one query |
| -------- | ------- | -------- | -------------------------: | -------------------------: | --------------------------: | ------------: | -------------: |
| unmerged | planned | FINAL    |                2541 / 2563 |            6418 / **6290** |               86655 / 80471 |     1206–1304 |    14311–15754 |
| unmerged | planned | no FINAL |                  758 / 536 |                1703 / 1542 |               21844 / 20273 |       289–421 |      3796–4221 |
| merged\* | planned | FINAL    |                  425 / 349 |            1275 / **1157** |               16672 / 15915 |       216–252 |      2712–2972 |
| merged\* | planned | no FINAL |                  425 / 299 |                  988 / 905 |               10934 / 10313 |       171–218 |      1846–2077 |

\* `OPTIMIZE TABLE page_view FINAL` returned after 84 s, but it left **14 parts and 207.2M rows for 200.0M Page Views**: 3.5 % of rows were still duplicates. The benchmark sets `optimize_throw_if_noop = 0`, so no error was raised, and the server log gave no reason. Possible causes: ClickHouse limits the size of a merge by the free disk space (a single-partition table needs room for a second copy of all its data in one merge), or it caps how many parts one merge takes. These are hypotheses, not confirmed causes.

Same data with monthly partitions (`adr0011-one-site-monthly`): 5 partitions. Here `OPTIMIZE … FINAL` took 194 s and merged **completely**, to 5 parts and 200.0M rows.

| State    | Table   | Mode     | 2 d first load cold / warm | 7 d first load cold / warm | 90 d first load cold / warm | 7 d one query | 90 d one query |
| -------- | ------- | -------- | -------------------------: | -------------------------: | --------------------------: | ------------: | -------------: |
| unmerged | monthly | FINAL    |                2939 / 2560 |            6529 / **6804** |               83293 / 80816 |     1288–1474 |    15516–16705 |
| unmerged | monthly | no FINAL |                  583 / 565 |                1867 / 1586 |               20675 / 19630 |       291–384 |      3681–4237 |
| merged   | monthly | FINAL    |                  544 / 299 |              953 / **823** |               10863 / 10717 |       166–199 |      1761–2038 |
| merged   | monthly | no FINAL |                  577 / 304 |                  991 / 886 |               10931 / 10499 |       172–238 |      1825–2121 |

At this volume, monthly partitions **don't** make `FINAL` faster on unmerged data (6.8 s against 6.3 s). A 7-day Period sits inside one or two monthly partitions, each holding about 100 overlapping parts, so `FINAL` merges about as much as it does on the planned table. What monthly partitions do give here is a merge that completes: fully merged, `FINAL` costs nothing (823 ms against 886 ms without it), while the planned table's incomplete merge left `FINAL` 28 % slower on the 7-day first load and 54 % slower on the 90-day one.

### What skipping FINAL would cost

On unmerged data, dropping `FINAL` counts every Page View 2.05 times and shifts p75 by up to 2 % for LCP, FCP and TTFB, up to 18 % for INP and up to 38 % for CLS (earlier Beacons carry no INP yet and a smaller CLS). Even the 96.5 %-merged table was still off by up to 26 % for CLS. Skipping `FINAL` is not an option. On fully merged data `FINAL` costs nothing measurable at any volume, and at 5M a month it was even slightly faster than leaving it out.

## Verdict

**Against the proposed budget, provisional until it is rerun on the target VM:**

| Budget                       | **Expected volume: 5M a month, one Site** (planned table as in ADR 0004) | Ticket scenario (planned table)                                  | Ceiling: ADR 0011 volume on one Site                                                  |
| ---------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 7 d first load ≤ 500 ms warm | **Met** (94 ms merged, 322 ms fully unmerged)                            | **Met** when merged (59 ms); just missed fully unmerged (581 ms) | **Missed**: 823 ms fully merged (monthly), 1157 ms on the 96.5 %-merged planned table |
| 7 d first load ≤ 1 s cold    | **Met** (82 ms merged, 307 ms fully unmerged)                            | **Met** (67 ms merged, 693 ms fully unmerged)                    | **Met only fully merged** (953 ms, monthly); 1275 ms on the planned table             |
| 90 d Chart ≤ 3 s             | **Met** when merged (975 ms for five in parallel); 4.0 s fully unmerged  | **Met** when merged (336 ms); 2.6 s fully unmerged               | **Missed** for five in parallel (10.7 s fully merged)                                 |

What this means:

- **The model holds:** one row per Beacon in a `ReplacingMergeTree(seq)` sorted by `(site, start date, page_view_id)`, read with `FINAL` and summarised with `quantileDD`. At the expected volume every query is inside the budget, with room to spare on the 7-day first load, and `FINAL` is the right choice. The sort key prunes well: a 7-day query reads about 1.2–1.3 rows per Hard Navigation Page View in the Period. **ADR 0004 and ADR 0005 are not amended.**
- **`FINAL` only hurts on unmerged data.** It costs 1.5–6.5× there compared with skipping it, because the overlapping parts have to be merged at read time. Real data is close to merged, and on merged data `FINAL` costs nothing. ClickHouse 26.8 needs no `FINAL` settings changed.
- **Memory is not a constraint at the expected volume.** One query peaked at 8 MiB on merged data and 142 MiB fully unmerged. Disk is about 3.6 GiB of Page Views after 13 months.
- **Volume per Site, not `FINAL`, is the long-term limit.** At ADR 0011's 50M a month on one Site, raw-row p75s on 4 vCPU miss the 7-day budget by about 1.7× and the 90-day budget by about 3.5×, even fully merged. That is 10× the expected volume.
- **Rule of thumb (merged, `FINAL`, 4 cores):** five queries in parallel take about 75 ms (M1 Pro) to 80–110 ms (Xeon) per million Hard Navigation Page Views in the Period. So a 7-day first load stays under 500 ms up to roughly 20–30M Page Views a month for one Site, and a 90-day Chart stays under 3 s up to roughly 10–15M a month. These are **estimates** interpolated between the scenarios.

## Decisions

1. **No monthly partitions (owner's decision).** At the expected volume, `PARTITION BY toYYYYMM(start_date)` made no measurable difference to reads, so the table stays as ADR 0004 describes it. What it would have given: a faster `OPTIMIZE` (44 s against 71 s), whole-part drops for the 13-month TTL instead of rewrites, and a merge that completed at ADR 0011's volume where the single-partition table stopped at 96.5 %. **Revisit it if one Site approaches ADR 0011's volume.** Adding a partition key later means rebuilding the table (`INSERT … SELECT` into a new one), which is a migration but not a model change.
2. **No rollups.** ADR 0005 already says rollups come "only once long Periods actually get slow". By the rule of thumb above, that is about 10–15M Page Views a month on one Site for 90-day Charts, or 20–30M for the 7-day first load: 2–6× the expected volume. A rollup built from a `ReplacingMergeTree` must be filled from the newest Beacon only (for example a periodic rebuild of closed hours, not a materialised view on insert).
3. **Note for `packages/query` (no ADR needed):** the Chart query must filter on `start_date` as well as `start_time`. ClickHouse does not derive a `start_date` range from a `start_time` predicate, so without it the primary key can't prune by date. See [sql/p75-time-series.sql](sql/p75-time-series.sql).
4. **Worth trying, not measured here:** `Float32` or a `Gorilla`/`ZSTD` codec for the Metric columns (each merged row is about 60 bytes on disk, mostly the five `Nullable(Float64)` Metrics), and `PREWHERE` on `navigation_type`. These would trim bytes read but not change the picture.

**Follow-up, outside this ticket:** ADR 0011 sizes our own instance at 4–8 vCPU and 16 GB for 50M a month. At the expected 5M a month, 4 vCPU and 8 GB meets every budget above, so that sizing can come down in a separate ADR change.

## How to confirm this on the target VM

See [README.md](README.md#running-it). In short, run the expected-volume scenario as root and compare the "first load" rows with the budget above:

```sh
sudo env "PATH=$PATH" SCENARIO=5m-month-one-site PAGE_VIEWS=64000000 SPAN_DAYS=388 SITE_SHARES=1 node src/main.ts all
```

The 50M scenarios only need rerunning if the expected volume changes.
