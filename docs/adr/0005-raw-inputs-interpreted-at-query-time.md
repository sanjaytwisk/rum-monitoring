---
status: accepted
---

# Store raw inputs, interpret them at query time

Stored Page View data is never rewritten when configuration changes. A Page View row has typed columns for built-in Metrics (Web Vitals, Navigation Timing phases) and built-in Dimensions (browser, device, country, hostname, path, Navigation Type, Sampling Rate, Session). Server-Timing Entries, User Timing Marks and Custom Data are stored as raw maps. Field Definitions and Label Rules apply at query time, so a new or changed one covers past data straight away, with no backfill.

## Decisions

- **Page Label** = the page's own label if it set one, otherwise the first Label Rule that matches hostname + path, otherwise "Other". The query API compiles the rules into a single `multiIf(match(…))` expression. The page's own label is stored. Rule-based labels are not stored.
- **Statistics are computed from raw rows** with `quantileDD` (DDSketch, 1% relative error). It handles CLS, which `quantileTiming` does not, and its states merge, so pre-aggregated rollups can be added later without changing results. We add rollups only once long Periods actually get slow.
- **Retention** works by TTL on the raw Page View table, optionally with longer-lived rollups. The durations themselves belong to the privacy and retention decision.

## Considered options

- **Type Server-Timing at ingest**, which is what SpeedCurve does. That makes a new Field Definition apply only from then on, unless past data is backfilled.
- **Store the Page Label at ingest and relabel with `ALTER … UPDATE`**. ClickHouse mutations rewrite whole data parts, and Page Label could never be part of the sort key.

## Consequences

If a hot Field Definition or Page Labels ever get too slow, they can be promoted to materialised columns. That is an optimisation, not a change to this model.
