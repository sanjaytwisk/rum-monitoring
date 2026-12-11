import { ClickhouseClient } from "@effect/sql-clickhouse";
import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { SiteCache } from "./site-cache.ts";

/** Whether ClickHouse answers a query within two seconds. */
const clickHouseAnswers = Effect.gen(function* () {
  const clickhouse = yield* ClickhouseClient.ClickhouseClient;
  return yield* clickhouse`SELECT 1`.pipe(
    Effect.timeout("2 seconds"),
    Effect.as(true),
    Effect.catchCause(() => Effect.succeed(false)),
  );
});

/**
 * `GET /healthz` answers `200` while the process is up. `GET /readyz` answers
 * `200` only while ClickHouse answers and the Site cache's last load from
 * Postgres succeeded, and `503` otherwise, saying which (ADR 0012).
 */
export const HealthRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/healthz", HttpServerResponse.text("ok")),
  HttpRouter.add(
    "GET",
    "/readyz",
    Effect.gen(function* () {
      const sites = yield* SiteCache;
      const [clickHouse, siteCache] = yield* Effect.all(
        [clickHouseAnswers, sites.isFresh],
        { concurrency: "unbounded" },
      );
      return yield* HttpServerResponse.json(
        { clickHouse, siteCache },
        { status: clickHouse && siteCache ? 200 : 503 },
      );
    }),
  ),
);
