import { Effect } from "effect";
import { SqlClient } from "effect/sql";

// A Site key is public (every page that embeds the Collector shows it) but
// unguessable: the 122 random bits of gen_random_uuid(), as 32 hex characters.
// Allowed hostname patterns are matched against a Beacon's Origin by ingest.
export const site = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    CREATE TABLE site
    (
        id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        name              text        NOT NULL,
        key               text        NOT NULL UNIQUE
                                      DEFAULT replace(gen_random_uuid()::text, '-', ''),
        time_zone         text        NOT NULL DEFAULT 'UTC',
        hostname_patterns text[]      NOT NULL
                                      CHECK (cardinality(hostname_patterns) > 0),
        created_at        timestamptz NOT NULL DEFAULT now()
    )
  `;
});
