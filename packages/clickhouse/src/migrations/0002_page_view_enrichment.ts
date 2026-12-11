import { ClickhouseClient } from "@effect/sql-clickhouse";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";

// The Dimensions ingest derives from the request, after which it discards the
// User-Agent and IP address (ADR 0003, ADR 0006). An empty string means
// unknown: ClickHouse advises against Nullable for LowCardinality columns.
export const pageViewEnrichment = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    ALTER TABLE page_view
        ADD COLUMN browser     LowCardinality(String) AFTER navigation_type,
        ADD COLUMN os          LowCardinality(String) AFTER browser,
        ADD COLUMN device_type LowCardinality(String) AFTER os,
        ADD COLUMN country     LowCardinality(String) AFTER device_type
  `;
}).pipe(Effect.provideService(ClickhouseClient.ClientMethod, "command"));
