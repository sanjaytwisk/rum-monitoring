import { NodeServices } from "@effect/platform-node";
import { assert, layer } from "@effect/vitest";
import { PostgresLive, migrate } from "@rum/postgres";
import { postgresEnv, startPostgres } from "@rum/test-databases";
import { ConfigProvider, Effect, Layer, Option } from "effect";
import { SiteId, createSite, findSite } from "../index.ts";

/** A migrated, throwaway Postgres for this file. */
const TestPostgres = Layer.unwrap(
  Effect.acquireRelease(Effect.promise(startPostgres), (postgres) =>
    Effect.promise(() => postgres.stop()),
  ).pipe(
    Effect.map((postgres) =>
      PostgresLive.pipe(
        Layer.tap((services) =>
          migrate.pipe(
            Effect.provide(services),
            Effect.provide(NodeServices.layer),
          ),
        ),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: postgresEnv(postgres) }),
          ),
        ),
      ),
    ),
  ),
);

layer(TestPostgres, { excludeTestServices: true, timeout: "2 minutes" })(
  "findSite",
  (it) => {
    it.effect("finds a Site by its id, among others", () =>
      Effect.gen(function* () {
        const shop = yield* createSite({
          name: "Shop",
          hostnamePatterns: ["shop.example.com"],
          timeZone: "Europe/Amsterdam",
        });
        yield* createSite({
          name: "Blog",
          hostnamePatterns: ["blog.example.com"],
        });

        assert.deepStrictEqual(yield* findSite(shop.id), Option.some(shop));
      }),
    );

    it.effect("finds nothing for an id no Site has", () =>
      Effect.gen(function* () {
        assert.deepStrictEqual(
          yield* findSite(SiteId.make("00000000-0000-4000-8000-000000000000")),
          Option.none(),
        );
      }),
    );
  },
);
