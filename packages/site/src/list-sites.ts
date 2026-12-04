import { Effect, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { Site } from "./site.ts";

const decodeSites = Schema.decodeUnknownEffect(Schema.Array(Site));

/** Every Site, oldest first. */
export const listSites = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql`
    SELECT id, name, key, time_zone, hostname_patterns
    FROM site
    ORDER BY created_at, id
  `;
  return yield* decodeSites(rows);
});
