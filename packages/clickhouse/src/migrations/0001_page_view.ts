import { ClickhouseClient } from "@effect/sql-clickhouse";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";

// One row per Beacon; ReplacingMergeTree(seq) keeps each Page View's newest
// Beacon (ADR 0004), read with FINAL. The table and sort key are the ones the
// storage spike validated (bench/storage-spike/RESULTS.md). start_date comes
// from the Collector's start time, never the arrival time, so a Page View that
// spans midnight stays one row. Columns that later tickets fill are added by
// their own migrations (ADR 0011).
export const pageView = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    CREATE TABLE page_view
    (
        site            UUID,
        start_date      Date MATERIALIZED toDate(start_time),
        page_view_id    UUID,
        seq             UInt32,
        start_time      DateTime64(3, 'UTC'),

        hostname        LowCardinality(String),
        path            String,
        navigation_type LowCardinality(String),

        lcp             Nullable(Float64),
        inp             Nullable(Float64),
        cls             Nullable(Float64),
        fcp             Nullable(Float64),
        ttfb            Nullable(Float64)
    )
    ENGINE = ReplacingMergeTree(seq)
    ORDER BY (site, start_date, page_view_id)
    TTL toDateTime(start_time) + INTERVAL 13 MONTH
  `;
}).pipe(Effect.provideService(ClickhouseClient.ClientMethod, "command"));
