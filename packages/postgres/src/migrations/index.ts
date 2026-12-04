import { PgMigrator } from "@effect/sql-pg";
import { site } from "./0001_site.ts";

/** Forward-only: never edit a migration once it is on `main`; add a new one. */
export const migrations = PgMigrator.fromRecord({
  "0001_site": site,
});
