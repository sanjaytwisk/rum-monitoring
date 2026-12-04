import { PgMigrator } from "@effect/sql-pg";
import { migrations } from "./migrations/index.ts";

/** Applies the pending Postgres migrations and returns the ones it applied. */
export const migrate = PgMigrator.run({ loader: migrations });
