---
status: accepted
---

# ClickHouse for Page Views, Postgres for everything else

Page View data is a wide, append-heavy, scan-and-aggregate workload: percentiles with filters and group-bys over hundreds of millions of rows. It lives in ClickHouse on a single node. Sites, Label Rules, Field Definitions, Dashboards, Budgets and users are small, relational and often edited, which ClickHouse handles badly, so they live in a small Postgres. Ingest caches what it needs from Postgres (Site keys and allowed hostnames), so Postgres is never on the Beacon hot path.

## Considered options

- **Postgres + TimescaleDB for everything**, the runner-up. One familiar database with the most mature TypeScript tooling. It was rejected because its columnstore, continuous aggregates, retention and sketch functions are TSL-licensed, not Apache-2. It is also one to two orders of magnitude slower on hot RUM-shaped queries, and it can only scale vertically or with read replicas.
- **DuckDB**: its single writer process clashes with a separate ingest service and query API, and it has no path to scale out.
- **Druid**: too many services to run for about 19 Page Views per second.
- **SQLite for metadata**: it would mean no extra service, but it blocks running more than one query API instance.

## Consequences

- Two datastores to run and back up. ClickHouse is Apache-2.0 and free to self-host, and runs as one Docker container locally.
- Scale-out path: ClickHouse shards plus a `Distributed` table, with a 3-node Keeper ensemble for replication. We plan for it but don't deploy it on day one.
- Research: [storage options](https://github.com/sanjaytwisk/rum-monitoring/blob/research/storage-options/docs/research/storage-options.md).
