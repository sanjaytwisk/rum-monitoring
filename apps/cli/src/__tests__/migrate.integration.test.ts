import { NodeServices } from "@effect/platform-node";
import { assert, layer } from "@effect/vitest";
import { clickHouseEnv, startClickHouse } from "@rum/test-databases";
import type { StartedClickHouseContainer } from "@testcontainers/clickhouse";
import { ConfigProvider, Effect, Layer } from "effect";
import { Command } from "effect/cli";
import { beforeAll } from "vitest";
import { rum } from "../rum.ts";

let clickHouse: StartedClickHouseContainer;

beforeAll(async () => {
  clickHouse = await startClickHouse();
  return async () => {
    await clickHouse.stop();
  };
});

const run = (...args: ReadonlyArray<string>) =>
  Command.runWith(rum, { version: "test" })(args).pipe(
    Effect.provide(
      Layer.mergeAll(
        NodeServices.layer,
        ConfigProvider.layer(
          ConfigProvider.fromEnv({ env: clickHouseEnv(clickHouse) }),
        ),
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

layer(Layer.empty)("rum migrate", (it) => {
  it.effect("creates the Page View table in an empty ClickHouse", () =>
    Effect.gen(function* () {
      yield* run("migrate");

      const table = yield* query("SHOW CREATE TABLE page_view FORMAT TSVRaw");
      assert.include(table, "ENGINE = ReplacingMergeTree(seq)");
      assert.include(table, "ORDER BY (site, start_date, page_view_id)");
      assert.include(table, "TTL toDateTime(start_time) + toIntervalMonth(13)");
    }),
  );

  it.effect("does nothing on a second run", () =>
    Effect.gen(function* () {
      yield* run("migrate");
      const before = yield* query(
        "SELECT name, metadata_modification_time FROM system.tables WHERE database = currentDatabase() ORDER BY name",
      );

      yield* run("migrate");

      const after = yield* query(
        "SELECT name, metadata_modification_time FROM system.tables WHERE database = currentDatabase() ORDER BY name",
      );
      assert.strictEqual(after, before);
    }),
  );
});
