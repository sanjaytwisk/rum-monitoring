import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import { postgresImage } from "./images.ts";

/** Starts a throwaway Postgres at the pinned version. Stop it in `afterAll`. */
export const startPostgres = (): Promise<StartedPostgreSqlContainer> =>
  new PostgreSqlContainer(postgresImage).start();
