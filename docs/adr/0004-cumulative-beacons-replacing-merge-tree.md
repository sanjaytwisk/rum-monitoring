---
status: accepted
---

# Cumulative Beacons, collapsed by ReplacingMergeTree

Every Beacon carries everything known about its Page View so far, plus a rising `seq`. Each Beacon is inserted as its own row into a `ReplacingMergeTree(seq)` sorted by `(site, start date, page_view_id)`. Background merges eventually keep only the newest row. Queries read with `FINAL`, so they see only the newest row even before a merge happens. Ingest never waits for a "last" Beacon, which can't be detected. If the hide Beacon is lost, the early Beacon's data survives.

## Considered options

- **Partial Beacons merged per column** (`AggregatingMergeTree` with `argMaxState` on every column). This saves about 1–2 KB per Beacon, but makes map columns and every query harder.
- **Ingest holds Page View state and writes once.** This makes ingest stateful, loses data on restart, and still has to guess when a Page View has ended.

## Consequences

- The start date in the sort key must be the Page View's start time as sent by the Collector, not the Beacon's arrival time. Otherwise a Page View that spans midnight splits into two rows.
- Individual Beacons are not kept once their rows merge. If the Collector ever needs debugging, a short-TTL `beacons_raw` table can be added.
