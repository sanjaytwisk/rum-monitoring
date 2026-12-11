import { NodeHttpServer, NodeServices } from "@effect/platform-node";
import { ClickhouseClient } from "@effect/sql-clickhouse";
import type { Beacon } from "@rum/beacon";
import { ClickHouseLive, migrate as migrateClickHouse } from "@rum/clickhouse";
import { PostgresLive, migrate as migratePostgres } from "@rum/postgres";
import {
  clickHouseEnv,
  postgresEnv,
  startClickHouse,
  startPostgres,
} from "@rum/test-databases";
import { ConfigProvider, Effect, Layer, Metric, Schedule } from "effect";
import { HttpBody, HttpClient } from "effect/http";
import { TestClock } from "effect/testing";
import { beaconsRejected, type RejectionReason } from "../beacon-rejected.ts";
import { Ingest } from "../ingest.ts";

const config = (env: Record<string, string>) =>
  ConfigProvider.layer(ConfigProvider.fromEnv({ env }));

/**
 * Starts throwaway ClickHouse and Postgres, migrated, and returns the
 * environment that reaches them. Call it in `beforeAll` and return its stop.
 */
export const startDatabases = async () => {
  const [clickHouse, postgres] = await Promise.all([
    startClickHouse(),
    startPostgres(),
  ]);
  const env = { ...clickHouseEnv(clickHouse), ...postgresEnv(postgres) };
  await Effect.runPromise(
    Effect.all([
      migrateClickHouse.pipe(Effect.provide(ClickHouseLive)),
      migratePostgres.pipe(Effect.provide(PostgresLive)),
    ]).pipe(Effect.provide(NodeServices.layer), Effect.provide(config(env))),
  );
  return {
    env,
    stop: async () => {
      await Promise.all([clickHouse.stop(), postgres.stop()]);
    },
  };
};

/**
 * Ingest on a random port with real ClickHouse and Postgres and the test's
 * Clock. Both database clients stay available to the test.
 */
export const ingest = (env: Record<string, string>) =>
  Ingest.pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(Layer.mergeAll(ClickHouseLive, PostgresLive)),
    Layer.provide(config(env)),
  );

/** Real Postgres alone, for setting up Sites before ingest starts. */
export const postgres = (env: Record<string, string>) =>
  PostgresLive.pipe(Layer.provide(config(env)));

/** The Origin a browser on `www.example.com` sends. */
export const exampleOrigin = "https://www.example.com";

/** POSTs a raw body as the Collector does, and returns the status. */
export const sendText = (body: string, origin: string | undefined) =>
  HttpClient.post("/", {
    body: HttpBody.text(body, "text/plain"),
    headers: origin === undefined ? {} : { origin },
  }).pipe(Effect.map((response) => response.status));

/** POSTs a Beacon as JSON, and returns the status. */
export const send = (
  beacon: unknown,
  origin: string | undefined = exampleOrigin,
) => sendText(JSON.stringify(beacon), origin);

export type BeaconJson = typeof Beacon.Encoded;

export const startTime = Date.UTC(2026, 11, 3, 10, 0, 0, 250);

export const beacon = (
  siteKey: string,
  pageViewId: string,
  seq: number,
  fields: Partial<BeaconJson> = {},
) =>
  ({
    siteKey,
    pageViewId,
    seq,
    startTime,
    hostname: "www.example.com",
    path: "/products/42",
    navigationType: "navigate",
    ...fields,
  }) satisfies BeaconJson;

/** The Page View's rows as a dashboard reads them, with FINAL. */
export const pageView = (pageViewId: string) =>
  Effect.gen(function* () {
    const clickhouse = yield* ClickhouseClient.ClickhouseClient;
    return yield* clickhouse`
      SELECT toString(site) AS site, seq, start_time, start_date, hostname,
             path, navigation_type, toString(session_id) AS session_id, lcp, inp, cls, fcp, ttfb
      FROM page_view FINAL
      WHERE page_view_id = ${clickhouse.param("UUID", pageViewId)}
    `;
  });

/** Polls in real time until the batch writer has caught up. */
export const eventually = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  done: (a: A) => boolean,
) =>
  effect.pipe(
    Effect.filterOrFail(done, () => "not yet"),
    Effect.retry({ schedule: Schedule.spaced("20 millis"), times: 250 }),
    TestClock.withLive,
  );

/** How many Beacons have been rejected for this reason so far. */
export const rejected = (reason: RejectionReason) =>
  Metric.value(Metric.withAttributes(beaconsRejected, { reason })).pipe(
    Effect.map((state) => state.count),
  );
