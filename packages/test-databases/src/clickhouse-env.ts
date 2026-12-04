import type { StartedClickHouseContainer } from "@testcontainers/clickhouse";

/** The environment the apps read to reach ClickHouse, pointing at a test container. */
export const clickHouseEnv = (
  clickHouse: StartedClickHouseContainer,
): Record<string, string> => ({
  CLICKHOUSE_URL: clickHouse.getHttpUrl(),
  CLICKHOUSE_USER: clickHouse.getUsername(),
  CLICKHOUSE_PASSWORD: clickHouse.getPassword(),
  CLICKHOUSE_DATABASE: clickHouse.getDatabase(),
});
