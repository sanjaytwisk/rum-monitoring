---
status: accepted
---

# One Chart definition, compiled to SQL on the server

Every question the dashboard asks of Page View data is a **Chart definition**: Metrics, a Statistic, a Segment, a Period and a view (`timeseries` with an Interval, `distribution` with buckets, or `breakdown` by a Dimension with a limit). It is one Effect Schema in `packages/query`. The server compiles it to ClickHouse SQL: it expands Field Definitions, compiles Label Rules into one `multiIf`, uses `quantileDD` (ADR 0005), and applies the Hard Navigation default. The browser never sends SQL. Every result carries the Page View count behind each point, bucket or bar.

## Decisions

- **Comparisons and Budgets reuse it.** A Comparison runs the same definition twice, with a different Segment or Period. A Budget runs it with a single-value view.
- **Dashboards are stored as documents.** A Dashboard is a Postgres row (name, default Segment, default Period) with its Charts in an ordered JSONB array. The array carries a `version`, and every entry is validated by the same schema. Charts refer to Field Definitions and saved Segments by id, so renaming one never breaks a Dashboard. Saved Periods are relative unless an absolute one is chosen.
- **Time follows the Site.** Each Site has a time zone (UTC by default) that sets day and week boundaries for everyone viewing it. The Interval is picked from the Period's length (for example hourly up to 2 days, daily up to 90 days) unless the Chart sets one.

## Considered options

- **One endpoint per kind of Chart.** Comparisons and Budgets would each need their own copy of the query logic, and their numbers could drift apart.
- **GraphQL or a cube-style semantic layer.** It is more general than one shape we fully control, and it is another system to run.
- **Normalised Dashboard tables** (`dashboard`, `chart`, `chart_metric`, …). They mean more joins and migrations for data that is always read and written as a whole.
- **The viewer's browser time zone.** Two people opening the same link would see different numbers.
