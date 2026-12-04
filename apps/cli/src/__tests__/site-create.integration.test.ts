import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { PostgresLive, migrate } from "@rum/postgres";
import { listSites } from "@rum/site";
import { postgresEnv, startPostgres } from "@rum/test-databases";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { ConfigProvider, Effect, Exit, Layer } from "effect";
import { Command } from "effect/cli";
import { TestConsole } from "effect/testing";
import { beforeAll } from "vitest";
import { rum } from "../rum.ts";

let postgres: StartedPostgreSqlContainer;

const config = () =>
  ConfigProvider.layer(ConfigProvider.fromEnv({ env: postgresEnv(postgres) }));

/** Real Postgres, as `rum` reaches it. */
const database = () =>
  PostgresLive.pipe(
    Layer.provideMerge(NodeServices.layer),
    Layer.provide(config()),
  );

beforeAll(async () => {
  postgres = await startPostgres();
  await Effect.runPromise(migrate.pipe(Effect.provide(database())));
  return async () => {
    await postgres.stop();
  };
});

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

const sites = () => listSites.pipe(Effect.provide(database()));

describe("rum site create", () => {
  it.effect("creates a Site in UTC and prints only its new Site key", () =>
    Effect.gen(function* () {
      const printed = yield* run(
        "site",
        "create",
        "--name",
        "Shop",
        "--hostname",
        "*.shop.com",
        "--hostname",
        "shop.com",
      );

      assert.strictEqual(printed.length, 1);
      const key = String(printed[0]);
      assert.match(key, /^[0-9a-f]{32}$/);

      const site = (yield* sites()).find((each) => each.key === key);
      assert.deepInclude(site, {
        name: "Shop",
        timeZone: "UTC",
        hostnamePatterns: ["*.shop.com", "shop.com"],
      });
    }),
  );

  it.effect("keeps the time zone it is given", () =>
    Effect.gen(function* () {
      const [key] = yield* run(
        "site",
        "create",
        "--name",
        "Blog",
        "--hostname",
        "blog.example.org",
        "--time-zone",
        "Europe/Amsterdam",
      );

      const site = (yield* sites()).find((each) => each.key === key);
      assert.strictEqual(site?.timeZone, "Europe/Amsterdam");
    }),
  );

  it.effect(
    "stores hostname patterns in lowercase, as browsers send them",
    () =>
      Effect.gen(function* () {
        const [key] = yield* run(
          "site",
          "create",
          "--name",
          "Shouty",
          "--hostname",
          "*.Shouty.EXAMPLE",
        );

        const site = (yield* sites()).find((each) => each.key === key);
        assert.deepStrictEqual(site?.hostnamePatterns, ["*.shouty.example"]);
      }),
  );

  it.effect("gives every Site its own key", () =>
    Effect.gen(function* () {
      const create = run(
        "site",
        "create",
        "--name",
        "Twin",
        "--hostname",
        "twin.example",
      );
      const [first] = yield* create;
      const [second] = yield* create;

      assert.notStrictEqual(first, second);
    }),
  );

  it.effect(
    "creates nothing without a hostname, or with an unknown time zone or a malformed hostname pattern",
    () =>
      Effect.gen(function* () {
        const before = (yield* sites()).length;

        const attempts = [
          ["site", "create", "--name", "None"],
          [
            "site",
            "create",
            "--name",
            "Mars",
            "--hostname",
            "mars.example",
            "--time-zone",
            "Mars/Olympus_Mons",
          ],
          [
            "site",
            "create",
            "--name",
            "Bad",
            "--hostname",
            "https://shop.com/",
          ],
          ["site", "create", "--name", "Bad", "--hostname", "shop.*.com"],
        ];
        for (const args of attempts) {
          const exit = yield* Effect.exit(run(...args));
          assert.isTrue(Exit.isFailure(exit), args.join(" "));
        }

        assert.strictEqual((yield* sites()).length, before);
      }),
  );
});
