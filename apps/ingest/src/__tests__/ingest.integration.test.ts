import { NodeHttpServer } from "@effect/platform-node";
import { ClickhouseClient } from "@effect/sql-clickhouse";
import { assert, it } from "@effect/vitest";
import type { Beacon } from "@rum/beacon";
import { ClickHouseLive, migrate } from "@rum/clickhouse";
import { clickHouseEnv, startClickHouse } from "@rum/test-databases";
import type { StartedClickHouseContainer } from "@testcontainers/clickhouse";
import { ConfigProvider, Effect, Layer, Schedule } from "effect";
import { HttpBody, HttpClient } from "effect/http";
import { TestClock } from "effect/testing";
import { beforeAll } from "vitest";
import { Ingest } from "../ingest.ts";

let clickHouse: StartedClickHouseContainer;

const config = (env: Record<string, string> = {}) =>
  ConfigProvider.layer(
    ConfigProvider.fromEnv({ env: { ...clickHouseEnv(clickHouse), ...env } }),
  );

beforeAll(async () => {
  clickHouse = await startClickHouse();
  await Effect.runPromise(
    migrate.pipe(Effect.provide(ClickHouseLive), Effect.provide(config())),
  );
  return async () => {
    await clickHouse.stop();
  };
});

/** Ingest on a random port, with real ClickHouse and the test's Clock. */
const ingest = (env?: Record<string, string>) =>
  Ingest.pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(ClickHouseLive),
    Layer.provide(config(env)),
  );

const send = (beacon: unknown) =>
  HttpClient.post("/", {
    body: HttpBody.text(JSON.stringify(beacon), "text/plain"),
  }).pipe(Effect.map((response) => response.status));

/** The Page View's rows as a dashboard reads them, with FINAL. */
const pageView = (pageViewId: string) =>
  Effect.gen(function* () {
    const clickhouse = yield* ClickhouseClient.ClickhouseClient;
    return yield* clickhouse`
      SELECT seq, start_time, start_date, hostname, path, navigation_type,
             lcp, inp, cls, fcp, ttfb
      FROM page_view FINAL
      WHERE page_view_id = ${clickhouse.param("UUID", pageViewId)}
    `;
  });

/** Polls in real time until the batch writer has caught up. */
const eventually = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  done: (a: A) => boolean,
) =>
  effect.pipe(
    Effect.filterOrFail(done, () => "not yet"),
    Effect.retry({ schedule: Schedule.spaced("20 millis"), times: 250 }),
    TestClock.withLive,
  );

const startTime = Date.UTC(2026, 11, 3, 10, 0, 0, 250);

type BeaconJson = typeof Beacon.Encoded;

const beacon = (
  pageViewId: string,
  seq: number,
  metrics: Partial<BeaconJson>,
) =>
  ({
    siteKey: "any-site-key",
    pageViewId,
    seq,
    startTime,
    hostname: "www.example.com",
    path: "/products/42",
    navigationType: "navigate",
    ...metrics,
  }) satisfies BeaconJson;

it.effect(
  "three Beacons for one Page View read back as one row with the newest values",
  () =>
    Effect.gen(function* () {
      const id = crypto.randomUUID();
      const beacons = [
        beacon(id, 1, { ttfb: 80, fcp: 400 }),
        beacon(id, 2, { ttfb: 80, fcp: 400, lcp: 1200, cls: 0.02 }),
        beacon(id, 3, { ttfb: 80, fcp: 400, lcp: 1500, cls: 0.1, inp: 96 }),
      ];
      for (const each of beacons) {
        assert.strictEqual(yield* send(each), 204);
        yield* TestClock.adjust("1 second");
        yield* eventually(pageView(id), (found) =>
          found.some((row) => row["seq"] === each.seq),
        );
      }

      assert.deepStrictEqual(yield* pageView(id), [
        {
          seq: 3,
          start_time: "2026-12-03 10:00:00.250",
          start_date: "2026-12-03",
          hostname: "www.example.com",
          path: "/products/42",
          navigation_type: "navigate",
          lcp: 1500,
          inp: 96,
          cls: 0.1,
          fcp: 400,
          ttfb: 80,
        },
      ]);
    }).pipe(Effect.provide(ingest())),
);

it.effect(
  "answers 204 before the write, and writes within about a second",
  () =>
    Effect.gen(function* () {
      const id = crypto.randomUUID();

      assert.strictEqual(yield* send(beacon(id, 1, { ttfb: 80 })), 204);
      assert.deepStrictEqual(yield* pageView(id), []);

      yield* TestClock.adjust("1 second");
      const rows = yield* eventually(pageView(id), (found) => found.length > 0);
      assert.strictEqual(rows.length, 1);
    }).pipe(Effect.provide(ingest())),
);

it.effect("writes as soon as a batch is full, without waiting", () =>
  Effect.gen(function* () {
    const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];

    for (const id of ids) {
      assert.strictEqual(yield* send(beacon(id, 1, { ttfb: 80 })), 204);
    }

    // The clock never moves: only the row count can trigger this write.
    for (const id of ids) {
      const rows = yield* eventually(pageView(id), (found) => found.length > 0);
      assert.strictEqual(rows.length, 1);
    }
  }).pipe(Effect.provide(ingest({ INGEST_FLUSH_ROWS: "3" }))),
);

it.effect(
  "a Page View whose Beacons arrive on either side of midnight stays one row",
  () => {
    const id = crypto.randomUUID();
    const page = { startTime: Date.UTC(2026, 11, 3, 23, 59, 59, 900) };

    const test = Effect.gen(function* () {
      yield* send(beacon(id, 1, { ...page, ttfb: 80 }));
      yield* TestClock.adjust("1 second");
      yield* eventually(pageView(id), (found) => found.length > 0);

      yield* TestClock.adjust("30 seconds");
      yield* send(beacon(id, 2, { ...page, ttfb: 80, lcp: 900 }));
      yield* TestClock.adjust("1 second");
      const rows = yield* eventually(pageView(id), (found) =>
        found.some((row) => row["seq"] === 2),
      );

      assert.strictEqual(rows.length, 1);
      assert.strictEqual(rows[0]?.["start_date"], "2026-12-03");
    }).pipe(Effect.provide(ingest()));

    // Set the clock before ingest starts: TestClock runs every sleep it
    // passes, and the flush loop sleeps once a second.
    return Effect.andThen(TestClock.setTime(page.startTime + 50), test);
  },
);

it.effect("rejects a body that is not a valid Beacon with 400", () =>
  Effect.gen(function* () {
    const { seq: _, ...withoutSeq } = beacon(crypto.randomUUID(), 1, {});

    assert.strictEqual(yield* send(withoutSeq), 400);
    assert.strictEqual(yield* send("not json"), 400);
  }).pipe(Effect.provide(ingest())),
);
