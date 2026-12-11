import { Effect, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { Site } from "./site.ts";

/** What it takes to create a Site; Postgres assigns its id and key. */
export const NewSite = Schema.Struct({
  name: Site.fields.name,
  hostnamePatterns: Site.fields.hostnamePatterns,
  /** UTC when left out. */
  timeZone: Schema.optionalKey(Site.fields.timeZone),
});
export type NewSite = typeof NewSite.Type;

const decodeNewSite = Schema.decodeUnknownEffect(NewSite);
const decodeSite = Schema.decodeUnknownEffect(Site);

/** Validates and stores a new Site, and returns it with its new Site key. */
export const createSite = Effect.fn("createSite")(function* (
  input: typeof NewSite.Encoded,
) {
  const site = yield* decodeNewSite(input);
  const sql = yield* SqlClient.SqlClient;
  const [row] = yield* sql`
    INSERT INTO site ${sql.insert({ timeZone: "UTC", ...site })}
    RETURNING id, name, key, time_zone, hostname_patterns
  `;
  return yield* decodeSite(row);
});
