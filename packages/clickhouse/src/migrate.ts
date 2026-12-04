import { ClickhouseMigrator } from "@effect/sql-clickhouse";
import { migrations } from "./migrations/index.ts";

/** Applies the pending ClickHouse migrations and returns the ones it applied. */
export const migrate = ClickhouseMigrator.run({ loader: migrations });
