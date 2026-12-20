import { ClickHouseLogLevel } from "@clickhouse/client";
import { ClickhouseClient } from "@effect/sql-clickhouse";
import { Config } from "effect";

/**
 * The ClickHouse client, configured from the environment. The driver's own
 * logging is off: it writes unstructured lines, and every failure already
 * reaches the caller as an `SqlError` to log (ADR 0012).
 */
export const ClickHouseLive = ClickhouseClient.layerConfig({
  url: Config.String("CLICKHOUSE_URL"),
  username: Config.String("CLICKHOUSE_USER"),
  password: Config.String("CLICKHOUSE_PASSWORD"),
  database: Config.String("CLICKHOUSE_DATABASE"),
  log: Config.succeed({ level: ClickHouseLogLevel.OFF }),
});
