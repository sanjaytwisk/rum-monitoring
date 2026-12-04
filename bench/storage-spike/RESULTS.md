# Storage spike results (issue #36)

**Verdict (provisional, because this didn't run on the target VM):** the storage model in ADR 0004 and ADR 0005 holds at the ticket's volume, so neither ADR is amended. Reading with `FINAL` adds almost nothing once data is merged. The 7-day dashboard first load is about 60 ms, or about 0.7 s in the worst case where nothing has merged. Two things need the owner's decision, and both are listed under [Proposed ADR changes](#proposed-adr-changes):

1. **Partition the table by month.** At the ticket's volume it made `FINAL` on unmerged data 2.7× faster on the 7-day query. At the higher volume it was the only layout where `OPTIMIZE … FINAL` actually merged everything, and then `FINAL` cost nothing. It also lets the 13-month TTL drop whole parts.
2. **Plan rollups before long Periods meet ADR 0011's volume.** At about 50M Page Views a month on one Site, a 90-day Chart reads 135M raw rows and takes 10–16 s on 4 vCPU even when merged, with or without `FINAL`. The 7-day first load is 0.8–1.2 s. The cost there is scanning raw rows with `quantileDD`, not `FINAL`. ADR 0005 already allows for this case ("we add rollups only once long Periods actually get slow").

Raw numbers: [results/ticket-50m.md](results/ticket-50m.md), [results/adr0011-one-site.md](results/adr0011-one-site.md), [results/adr0011-one-site-monthly.md](results/adr0011-one-site-monthly.md), each with its `.json`. How the data is generated, and how to rerun everything: [README.md](README.md).

## Hardware: a sandbox, not the target VM

| | This run | Target VM (ADR 0011) |
| --- | --- | --- |
| CPU | 4 vCPU, Intel Xeon @ 2.10 GHz (cloud VM, 1 thread per core) | 4–8 vCPU (e.g. Hetzner Cloud) |
| RAM | 15.7 GiB | 16 GB |
| Disk | virtio block device (`vda`, reported as rotational; type unknown) | local NVMe on most Hetzner plans |
| ClickHouse | 26.8.54.12 (LTS) in Docker, no CPU or memory caps, default settings | pinned version in Compose |
| Shared | The load generator and the benchmark ran on the same VM | |

The sandbox is close to the **small end** of the target range, so these numbers should be roughly what a 4 vCPU target VM gives. An 8 vCPU VM should do better, but that is an **estimate**: nothing was measured on 8 vCPU. Disk speed is unknown and matters most for the cold runs. The OS page cache was dropped before every cold run.

## Scenarios that were run

| Scenario | Page Views | Span | Sites | Beacon rows (unmerged) | On disk unmerged → merged | Load time |
| --- | ---: | --- | --- | ---: | --- | ---: |
| `ticket-50m`: the ticket's ~50M | 50.0M | 388 days (13 months minus a week) | 5; Site 1 has 40 % (20.0M) | 102.5M | 5.1 GiB → 2.8 GiB per table | 221 s, both tables |
| `adr0011-one-site`: ADR 0011's ~50M **a month**, all on one Site | 200.0M | 120 days | 1 | 410.0M | 20.3 GiB → 11.7 GiB | 410 s |
| `adr0011-one-site-monthly`: same, monthly partitions | 200.0M | 120 days | 1 | 410.0M | 20.3 GiB → 11.3 GiB | 408 s |

All of these are real runs; none of the row counts or sizes are extrapolated. Each Page View has 1–4 Beacons (2.05 on average), and every Beacon is its own row until merged. About 53 bytes per row on disk unmerged, and about 60 bytes per merged row (each merged row holds a whole Page View).

**"Unmerged"** means merges were stopped for the whole load: every Page View with more than one Beacon has duplicate rows, across the whole span, in 100–400 parts. That is the worst case. In production only the last minutes to hours would look like this, because background merges collapse a Page View's Beacons soon after they arrive. **"Merged"** means after `OPTIMIZE TABLE … FINAL`. Real data sits between the two, much closer to "merged".

## Latency budget for the dashboard's first load (proposed)

The M1 Site page loads five Charts at once (one per Metric, 7-day Period, daily Interval, Hard Navigations, Site time zone), and they stream in as each finishes. Proposed budget, measured on the target VM as the wall time until **all five** queries have returned:

| What | Warm | Cold (caches dropped) |
| --- | ---: | ---: |
| **Dashboard first load: five 7-day Metric queries in parallel** | **≤ 500 ms** | ≤ 1 s |
| One 7-day Metric query alone | ≤ 250 ms | – |
| A 90-day Chart (not on first load; a Period the User picks) | ≤ 3 s | – |

The warm 500 ms leaves room for TanStack Start's server render, the network and ECharts, so that the page feels instant after sign-in. The 90-day budget is looser because it is an explicit choice by the User, and it is the Period that decides whether rollups are needed.

## Results

All times are on the sandbox above. "First load" means five Metric queries in parallel (wall ms); "one query" is the median server time of a single Metric query, warm.

### Ticket scenario: 50M Page Views, Site 1 = 20M over 13 months

Site 1 has 93k Hard Navigation Page Views in the last 2 days, 324k in 7 days and 4.2M in 90 days.

| State | Table | Mode | 7 d first load cold / warm | 90 d first load cold / warm | 7 d one query | 90 d one query |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| unmerged | planned | FINAL | 693 / **581** | 3003 / 2618 | 153–181 | 538–576 |
| unmerged | planned | no FINAL | 145 / 89 | 856 / 752 | 34–41 | 155–170 |
| unmerged | monthly | FINAL | 235 / **214** | 2005 / 1912 | 40–54 | 360–389 |
| unmerged | monthly | no FINAL | 98 / 76 | 841 / 675 | 23–32 | 140–171 |
| merged | planned | FINAL | 67 / **59** | 464 / 336 | 16–22 | 74–102 |
| merged | planned | no FINAL | 78 / 58 | 406 / 361 | 22–24 | 84–91 |
| merged | monthly | FINAL | 76 / 56 | 419 / 384 | 20–26 | 70–102 |
| merged | monthly | no FINAL | 87 / 64 | 477 / 385 | 27–29 | 83–96 |

2-day hourly first load: 26–58 ms merged, 330–652 ms unmerged planned, 85–98 ms unmerged monthly. `OPTIMIZE … FINAL` took 90 s on the planned table and 51 s on the monthly one.

### ADR 0011 volume: 200M Page Views over 120 days, all on one Site

Site 1 has 3.0M Hard Navigation Page Views in the last 2 days, 10.5M in 7 days and 135M in 90 days.

| State | Table | Mode | 2 d first load cold / warm | 7 d first load cold / warm | 90 d first load cold / warm | 7 d one query | 90 d one query |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| unmerged | planned | FINAL | 2541 / 2563 | 6418 / **6290** | 86655 / 80471 | 1206–1304 | 14311–15754 |
| unmerged | planned | no FINAL | 758 / 536 | 1703 / 1542 | 21844 / 20273 | 289–421 | 3796–4221 |
| merged\* | planned | FINAL | 425 / 349 | 1275 / **1157** | 16672 / 15915 | 216–252 | 2712–2972 |
| merged\* | planned | no FINAL | 425 / 299 | 988 / 905 | 10934 / 10313 | 171–218 | 1846–2077 |

\* `OPTIMIZE TABLE page_view FINAL` returned after 84 s, but it left **14 parts and 207.2M rows for 200.0M Page Views**: 3.5 % of rows were still duplicates. The benchmark sets `optimize_throw_if_noop = 0`, so no error was raised, and the server log gave no reason. Possible causes: ClickHouse limits the size of a merge by the free disk space (a single-partition table needs room for a second copy of all its data in one merge), or it caps how many parts one merge takes. These are hypotheses, not confirmed causes. Either way, it is one more reason for monthly partitions: a merge then only ever covers one month.

Same data with monthly partitions (`adr0011-one-site-monthly`): 5 partitions. Here `OPTIMIZE … FINAL` took 194 s and merged **completely**, to 5 parts and 200.0M rows.

| State | Table | Mode | 2 d first load cold / warm | 7 d first load cold / warm | 90 d first load cold / warm | 7 d one query | 90 d one query |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| unmerged | monthly | FINAL | 2939 / 2560 | 6529 / **6804** | 83293 / 80816 | 1288–1474 | 15516–16705 |
| unmerged | monthly | no FINAL | 583 / 565 | 1867 / 1586 | 20675 / 19630 | 291–384 | 3681–4237 |
| merged | monthly | FINAL | 544 / 299 | 953 / **823** | 10863 / 10717 | 166–199 | 1761–2038 |
| merged | monthly | no FINAL | 577 / 304 | 991 / 886 | 10931 / 10499 | 172–238 | 1825–2121 |

At this volume, monthly partitions **don't** make `FINAL` faster on unmerged data (6.8 s against 6.3 s). A 7-day Period sits inside one or two monthly partitions, each holding about 100 overlapping parts, so `FINAL` merges about as much as it does on the planned table. The gain at the ticket's volume came from the planned table's parts each spanning all five Sites and about 8 days. What monthly partitions do give here is a merge that completes: fully merged, `FINAL` costs nothing (823 ms against 886 ms without it), while the planned table's incomplete merge left `FINAL` 28 % slower on the 7-day first load and 54 % slower on the 90-day one.

### What skipping FINAL would cost

On unmerged data, dropping `FINAL` counts every Page View 2.05 times and shifts p75 by up to 2 % for LCP, FCP and TTFB, up to 18 % for INP and up to 38 % for CLS (earlier Beacons carry no INP yet and a smaller CLS). Even the 96.5 %-merged table was still off by up to 26 % for CLS. Skipping `FINAL` is not an option. The good news is that on fully merged data `FINAL` costs nothing measurable, at both volumes. On the 96.5 %-merged planned table at ADR 0011's volume it cost 15–55 %.

## Verdict

**Against the proposed budget, provisional until it is rerun on the target VM:**

| Budget | Ticket scenario (planned table as in ADR 0004) | ADR 0011 volume on one Site |
| --- | --- | --- |
| 7 d first load ≤ 500 ms warm | **Met** when merged (59 ms). Just missed fully unmerged (581 ms), which is a worst case that real data shouldn't reach. | **Missed**: 823 ms fully merged (monthly), 1157 ms on the 96.5 %-merged planned table |
| 7 d first load ≤ 1 s cold | **Met** (67 ms merged, 693 ms fully unmerged) | **Met only fully merged** (953 ms, monthly); 1275 ms on the planned table |
| 90 d Chart ≤ 3 s | **Met** when merged (336 ms); 2.6 s fully unmerged | **Missed** for five in parallel (10.7 s fully merged); one Metric alone takes 1.8–2.0 s |

What this means:

- **The model holds:** one row per Beacon in a `ReplacingMergeTree(seq)` sorted by `(site, start date, page_view_id)`, read with `FINAL` and summarised with `quantileDD`. At the volume the ticket names, every query is well inside the budget, and `FINAL` is the right choice. The sort key prunes well: a 7-day query reads about 1.3 rows per Hard Navigation Page View in the Period. Nothing here suggests changing the sort key, so **ADR 0004 and ADR 0005 are not amended** in this PR.
- **`FINAL` only hurts on unmerged data.** It costs 3.5–6.5× there, because the overlapping parts have to be merged at read time. Monthly partitioning cut that 2.7× on the 7-day query at the ticket's volume, but not at ADR 0011's volume (see above). ClickHouse 26.8 already avoids merging across partitions on its own when the partition key comes from the sort key (`enable_automatic_decision_for_merging_across_partitions_for_final = 1`), so `do_not_merge_across_partitions_select_final` doesn't need to be set.
- **Volume per Site, not `FINAL`, is the real limit.** ADR 0011 sizes the install for about 50M Page Views a month, while the ticket asked for 50M in total, which is about 13× less once 13 months are retained. If one Site carries most of that traffic, raw-row p75s on 4 vCPU miss the 7-day budget by about 1.7× and the 90-day budget by about 3.5×, even fully merged and with or without `FINAL`. Five parallel queries on 4 cores take about as long as running them one after another. An 8 vCPU VM may roughly halve the parallel wall time, but that is an **estimate**: 8 vCPU was not measured. Rollups (ADR 0005's escape hatch) or a smaller first-load Period would be needed to meet the budget. These are separate decisions.
- **Rule of thumb from these runs (sandbox, merged, `FINAL`):** about 15–25 ms per million Hard Navigation Page Views in the Period, for one Metric query on its own. Five queries in parallel on 4 cores take about 80–110 ms per million Hard Navigation Page Views in the Period. So a 7-day first load stays under 500 ms up to roughly 4.5–6M Hard Navigation Page Views a week for one Site, which is about 20–30M Page Views a month. This is an **estimate** interpolated between the two scenarios.

## Proposed ADR changes (for the owner to decide; none are made in this PR)

1. **ADR 0004: add `PARTITION BY toYYYYMM(start_date)` and `ttl_only_drop_parts = 1`.** Evidence: at the ticket's volume, `FINAL` on unmerged data was 2.7× faster on the 7-day query and 1.4× on the 90-day one, and `OPTIMIZE` was 1.8× faster. At ADR 0011's volume there was no read-time gain while unmerged, but the merge completed (the single-partition table stopped at 96.5 %), and the fully merged table met the cold 7-day budget while the planned table did not. Each merge is bounded to one month. TTL can then drop whole monthly parts instead of rewriting them. The cost: about 14 partitions per table (well within limits), and queries over a Period still read only the partitions they need. The partition key derives from `start_date`, which is in the sort key, so a Page View's Beacons always land in the same partition and per-partition `FINAL` stays correct.
2. **ADR 0005: set the threshold for adding rollups.** Proposal: add an `AggregatingMergeTree` rollup of `quantileDDState` per Site, Metric, hour and the built-in Dimensions once one Site passes about 20M Page Views a month (the estimate above, to be checked on the target VM), or as soon as a 90-day Period becomes a default view. The states merge, so results don't change (ADR 0005 already relies on this). A rollup built from a `ReplacingMergeTree` needs care: it must be filled from the newest Beacon only (for example a periodic rebuild of closed hours, not a materialised view on insert).
3. **Note for `packages/query` (no ADR needed):** the Chart query must filter on `start_date` as well as `start_time`. ClickHouse does not derive a `start_date` range from a `start_time` predicate, so without it the primary key can't prune by date. See [sql/p75-time-series.sql](sql/p75-time-series.sql).
4. **Worth trying, not measured here:** `Float32` or a `Gorilla`/`ZSTD` codec for the Metric columns (each merged row is about 60 bytes on disk, mostly the five `Nullable(Float64)` Metrics), and `PREWHERE` on `navigation_type`. These would trim bytes read but not change the picture.

## How to confirm this on the target VM

See the test plan in the PR, or [README.md](README.md#running-it). In short: run the `ticket-50m` scenario as root, then the `adr0011-one-site` and `adr0011-one-site-monthly` scenarios, and compare the "first load" rows with the budget above. If the 7-day first load at ADR 0011 volume comes in under 500 ms on the real 8 vCPU VM, proposal 2 can wait.
