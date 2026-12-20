import { ClickhouseMigrator } from "@effect/sql-clickhouse";
import { pageView } from "./0001_page_view.ts";
import { pageViewEnrichment } from "./0002_page_view_enrichment.ts";
import { pageViewSession } from "./0003_page_view_session.ts";

/** Forward-only: never edit a migration once it is on `main`; add a new one. */
export const migrations = ClickhouseMigrator.fromRecord({
  "0001_page_view": pageView,
  "0002_page_view_enrichment": pageViewEnrichment,
  "0003_page_view_session": pageViewSession,
});
