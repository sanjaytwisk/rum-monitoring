import { Array, Effect, Option, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { Site, type SiteId } from "./site.ts";

const decodeSite = Schema.decodeUnknownEffect(Site);

/** The Site with this id, if there is one. */
export const findSite = Effect.fn("findSite")(function* (id: SiteId) {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql`
    SELECT id, name, key, time_zone, hostname_patterns
    FROM site
    WHERE id = ${id}
  `;
  return yield* Effect.transposeOption(
    Option.map(Array.head(rows), decodeSite),
  );
});
