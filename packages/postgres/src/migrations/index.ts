import { PgMigrator } from "@effect/sql-pg";
import { user } from "./0002_user.ts";
import { signIn } from "./0003_sign_in.ts";
import { site } from "./0004_site.ts";

/** Forward-only: never edit a migration once it is on `main`; add a new one. */
export const migrations = PgMigrator.fromRecord({
  "0002_user": user,
  "0003_sign_in": signIn,
  "0004_site": site,
});
