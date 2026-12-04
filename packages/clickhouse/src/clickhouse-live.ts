import { ClickhouseClient } from "@effect/sql-clickhouse";
import { Config } from "effect";

/** The ClickHouse client, configured from the environment. */
export const ClickHouseLive = ClickhouseClient.layerConfig({
  url: Config.String("CLICKHOUSE_URL"),
  username: Config.String("CLICKHOUSE_USER"),
  password: Config.String("CLICKHOUSE_PASSWORD"),
  database: Config.String("CLICKHOUSE_DATABASE"),
});
