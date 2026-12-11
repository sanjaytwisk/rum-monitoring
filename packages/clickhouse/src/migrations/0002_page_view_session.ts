import { ClickhouseClient } from "@effect/sql-clickhouse";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";

// The Session a Page View belongs to, NULL without consent (ADR 0006).
// Adding a Nullable column is a metadata change: no part is rewritten.
export const pageViewSession = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    ALTER TABLE page_view
    ADD COLUMN session_id Nullable(UUID) AFTER navigation_type
  `;
}).pipe(Effect.provideService(ClickhouseClient.ClientMethod, "command"));
