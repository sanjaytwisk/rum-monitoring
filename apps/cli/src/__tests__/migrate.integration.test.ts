import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { PostgresLive } from "@rum/postgres";
import {
  clickHouseEnv,
  postgresEnv,
  startClickHouse,
  startPostgres,
} from "@rum/test-databases";
import type { StartedClickHouseContainer } from "@testcontainers/clickhouse";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { ConfigProvider, Effect, Layer } from "effect";
import { Command } from "effect/cli";
import { SqlClient } from "effect/sql";
import { TestConsole } from "effect/testing";
import { beforeAll } from "vitest";
import { rum } from "../rum.ts";

let clickHouse: StartedClickHouseContainer;
let postgres: StartedPostgreSqlContainer;

beforeAll(async () => {
  [clickHouse, postgres] = await Promise.all([
    startClickHouse(),
    startPostgres(),
  ]);
  return async () => {
    await Promise.all([clickHouse.stop(), postgres.stop()]);
  };
});

const config = () =>
  ConfigProvider.layer(
    ConfigProvider.fromEnv({
      env: { ...clickHouseEnv(clickHouse), ...postgresEnv(postgres) },
    }),
  );

/** Runs `rum` with these arguments and returns the lines it printed. */
const run = (...args: ReadonlyArray<string>) =>
  Command.runWith(rum, { version: "test" })(args).pipe(
    Effect.andThen(TestConsole.logLines),
    Effect.provide(
      Layer.mergeAll(
        NodeServices.layer,
        Layer.fresh(TestConsole.layer), // only this run's lines
        config(),
      ),
    ),
  );

const query = (sql: string) =>
  Effect.promise(async () => {
    const url = new URL(clickHouse.getHttpUrl());
    url.searchParams.set("database", clickHouse.getDatabase());
    url.searchParams.set("query", sql);
    const response = await fetch(url, {
      headers: {
        "X-ClickHouse-User": clickHouse.getUsername(),
        "X-ClickHouse-Key": clickHouse.getPassword(),
      },
    });
    return (await response.text()).trim();
  });

/** A Postgres table's columns, in order. */
const postgresColumns = (table: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<{ readonly column: string }>`
    SELECT column_name AS column
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${table}
    ORDER BY ordinal_position
  `;
    return rows.map((row) => row.column);
  }).pipe(Effect.provide(PostgresLive), Effect.provide(config()));

// The cases share one container per database and run in order, so each one
// brings the databases to the state they need instead of relying on the other.
describe("rum migrate", () => {
  it.effect("creates every table in empty databases", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* run("migrate"), [
        "ClickHouse: applied 0001_page_view",
        "ClickHouse: applied 0002_page_view_enrichment",
        "ClickHouse: applied 0003_page_view_session",
        "Postgres: applied 0002_user",
        "Postgres: applied 0003_sign_in",
        "Postgres: applied 0004_site",
      ]);

      const table = yield* query("SHOW CREATE TABLE page_view FORMAT TSVRaw");
      assert.include(table, "ENGINE = ReplacingMergeTree(seq)");
      assert.include(table, "ORDER BY (site, start_date, page_view_id)");
      assert.include(table, "TTL toDateTime(start_time) + toIntervalMonth(13)");
    }),
  );

  it.effect("creates the Site table in Postgres", () =>
    Effect.gen(function* () {
      yield* run("migrate"); // applies anything still pending

      assert.deepStrictEqual(yield* postgresColumns("site"), [
        "id",
        "name",
        "key",
        "time_zone",
        "hostname_patterns",
        "created_at",
      ]);
    }),
  );

  it.effect("does nothing on a second run", () =>
    Effect.gen(function* () {
      yield* run("migrate"); // applies anything still pending
      const before = yield* query(
        "SELECT name, metadata_modification_time FROM system.tables WHERE database = currentDatabase() ORDER BY name",
      );

      assert.deepStrictEqual(yield* run("migrate"), [
        "ClickHouse is up to date.",
        "Postgres is up to date.",
      ]);

      const after = yield* query(
        "SELECT name, metadata_modification_time FROM system.tables WHERE database = currentDatabase() ORDER BY name",
      );
      assert.strictEqual(after, before);
    }),
  );
});
