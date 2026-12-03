import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { beforeAll, expect, test } from "vitest";
import { postgresImage, startPostgres } from "../index.ts";

let postgres: StartedPostgreSqlContainer;

beforeAll(async () => {
  postgres = await startPostgres();
  return async () => {
    await postgres.stop();
  };
});

test("starts Postgres at the pinned version", async () => {
  const result = await postgres.exec([
    "psql",
    "--username",
    postgres.getUsername(),
    "--dbname",
    postgres.getDatabase(),
    "--tuples-only",
    "--no-align",
    "--command",
    "SHOW server_version",
  ]);

  expect(result.exitCode).toBe(0);
  expect(postgresImage).toContain(`:${result.output.trim()}-`);
});
