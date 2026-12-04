import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";

/** The environment the apps read to reach Postgres, pointing at a test container. */
export const postgresEnv = (
  postgres: StartedPostgreSqlContainer,
): Record<string, string> => ({
  POSTGRES_URL: postgres.getConnectionUri(),
});
