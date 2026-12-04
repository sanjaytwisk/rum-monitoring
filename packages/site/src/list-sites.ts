import { Array, Effect, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { Site } from "./site.ts";

const decodeSite = Schema.decodeUnknownEffect(Site);

/**
 * Every Site, oldest first. A row that no longer decodes (edited by hand, or
 * a time zone the runtime stopped knowing) is logged and left out, so it
 * cannot take every other Site down with it.
 */
export const listSites = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{ readonly id: unknown }>`
    SELECT id, name, key, time_zone, hostname_patterns
    FROM site
    ORDER BY created_at, id
  `;
  const sites = yield* Effect.forEach(rows, (row) =>
    decodeSite(row).pipe(
      Effect.tapError((error) =>
        Effect.logError("Leaving out a Site row that does not decode", {
          id: row.id,
          error: error.message,
        }),
      ),
      Effect.option,
    ),
  );
  return Array.getSomes(sites);
});
