import { ClickhouseMigrator } from "@effect/sql-clickhouse";
import { pageView } from "./0001_page_view.ts";

/** Forward-only: never edit a migration once it is on `main`; add a new one. */
export const migrations = ClickhouseMigrator.fromRecord({
  "0001_page_view": pageView,
});
