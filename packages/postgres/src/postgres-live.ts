import { PgClient } from "@effect/sql-pg";
import { Config, String } from "effect";

/**
 * The Postgres client, configured from `POSTGRES_URL`. Columns are snake_case
 * in SQL and camelCase in TypeScript: result rows and `sql.insert(…)` keys are
 * converted both ways.
 */
export const PostgresLive = PgClient.layerConfig({
  url: Config.Redacted("POSTGRES_URL"),
  transformResultNames: Config.succeed(String.snakeToCamel),
  transformQueryNames: Config.succeed(String.camelToSnake),
});
