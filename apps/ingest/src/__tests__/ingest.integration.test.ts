import { assert, it } from "@effect/vitest";
import { createSite, type Site } from "@rum/site";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { beforeAll } from "vitest";
import {
  beacon as beaconFor,
  eventually,
  ingest,
  pageView,
  postgres,
  send,
  startDatabases,
  type BeaconJson,
} from "./test-ingest.ts";

let env: Record<string, string>;
let site: Site;

beforeAll(async () => {
  const databases = await startDatabases();
  env = databases.env;
  site = await Effect.runPromise(
    createSite({ name: "Example", hostnamePatterns: ["www.example.com"] }).pipe(
      Effect.provide(postgres(env)),
    ),
  );
  return databases.stop;
});

const beacon = (pageViewId: string, seq: number, fields: Partial<BeaconJson>) =>
  beaconFor(site.key, pageViewId, seq, fields);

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
          site: site.id,
          seq: 3,
          start_time: "2026-12-03 10:00:00.250",
          start_date: "2026-12-03",
          hostname: "www.example.com",
          path: "/products/42",
          navigation_type: "navigate",
          session_id: null,
          lcp: 1500,
          inp: 96,
          cls: 0.1,
          fcp: 400,
          ttfb: 80,
        },
      ]);
    }).pipe(Effect.provide(ingest(env))),
);

it.effect("stores the Session id a Beacon carries on its Page View", () =>
  Effect.gen(function* () {
    const id = crypto.randomUUID();
    const sessionId = crypto.randomUUID();

    assert.strictEqual(yield* send(beacon(id, 1, { sessionId })), 204);
    yield* TestClock.adjust("1 second");

    const [row] = yield* eventually(pageView(id), (found) => found.length > 0);
    assert.strictEqual(row?.["session_id"], sessionId);
  }).pipe(Effect.provide(ingest(env))),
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
    }).pipe(Effect.provide(ingest(env))),
);

it.effect(
  "trims a hostname or path over its limit rather than rejecting it",
  () =>
    Effect.gen(function* () {
      const id = crypto.randomUUID();
      const hostname = `${"h".repeat(300)}.example.com`;
      const path = `/${"p".repeat(5_000)}`;

      assert.strictEqual(yield* send(beacon(id, 1, { hostname, path })), 204);
      yield* TestClock.adjust("1 second");

      const [row] = yield* eventually(
        pageView(id),
        (found) => found.length > 0,
      );
      assert.strictEqual(row?.["hostname"], "h".repeat(253));
      assert.strictEqual(row?.["path"], `/${"p".repeat(2_047)}`);
    }).pipe(Effect.provide(ingest(env))),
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
  }).pipe(Effect.provide(ingest({ ...env, INGEST_FLUSH_ROWS: "3" }))),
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
    }).pipe(Effect.provide(ingest(env)));

    // Set the clock before ingest starts: TestClock runs every sleep it
    // passes, and the flush loop sleeps once a second.
    return Effect.andThen(TestClock.setTime(page.startTime + 50), test);
  },
);
