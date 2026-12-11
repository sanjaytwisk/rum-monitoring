import { assert, it } from "@effect/vitest";
import { createSite, type Site } from "@rum/site";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { beforeAll } from "vitest";
import {
  beacon,
  clickHouse,
  eventually,
  get,
  ingest,
  metrics,
  pageView,
  postgres,
  send,
  startDatabases,
} from "./test-ingest.ts";

let env: Record<string, string>;
let site: Site;
let stopClickHouse: () => Promise<void>;
let stopPostgres: () => Promise<void>;

beforeAll(async () => {
  const databases = await startDatabases();
  ({ env, stopClickHouse, stopPostgres } = databases);
  site = await Effect.runPromise(
    createSite({ name: "Example", hostnamePatterns: ["www.example.com"] }).pipe(
      Effect.provide(postgres(env)),
    ),
  );
  return databases.stop;
});

const valid = (pageViewId = crypto.randomUUID()) =>
  beacon(site.key, pageViewId, 1);

it.effect(
  "Beacons buffered before a graceful shutdown are in ClickHouse afterwards",
  () =>
    Effect.gen(function* () {
      const ids = [crypto.randomUUID(), crypto.randomUUID()];

      // The clock never moves and the batch never fills: only shutdown writes.
      yield* Effect.forEach(ids, (id) => send(valid(id))).pipe(
        Effect.provide(ingest(env)),
      );

      for (const id of ids) {
        const rows = yield* pageView(id).pipe(Effect.provide(clickHouse(env)));
        assert.strictEqual(rows.length, 1, id);
      }
    }),
);

it.effect("/healthz and /readyz answer 200 while both databases are up", () =>
  Effect.gen(function* () {
    assert.strictEqual((yield* get("/healthz")).status, 200);
    assert.deepStrictEqual(yield* get("/readyz"), {
      status: 200,
      text: JSON.stringify({ clickHouse: true, siteCache: true }),
    });
  }).pipe(Effect.provide(ingest(env))),
);

// Last: it stops both databases.
it.effect(
  "with ClickHouse stopped, Beacons get 204 until the buffer cap, then are dropped and counted",
  () =>
    Effect.gen(function* () {
      yield* Effect.promise(stopClickHouse);
      const statuses = [];
      for (let i = 0; i < 3; i++) statuses.push(yield* send(valid()));
      // The failed write keeps its rows, so the buffer stays full.
      yield* TestClock.adjust("1 second");
      for (let i = 0; i < 2; i++) statuses.push(yield* send(valid()));

      assert.deepStrictEqual(statuses, [204, 204, 204, 503, 503]);
      const exposed = yield* metrics;
      assert.strictEqual(exposed.get("ingest_beacons_dropped"), 2);
      assert.strictEqual(exposed.get("ingest_buffer_depth"), 3);
      assert.strictEqual((yield* get("/healthz")).status, 200);
      assert.deepStrictEqual(yield* get("/readyz"), {
        status: 503,
        text: JSON.stringify({ clickHouse: false, siteCache: true }),
      });

      yield* Effect.promise(stopPostgres);
      yield* TestClock.adjust("30 seconds");
      yield* eventually(get("/readyz"), ({ text }) =>
        text.includes('"siteCache":false'),
      );
    }).pipe(Effect.provide(ingest({ ...env, INGEST_BUFFER_CAP: "3" }))),
);
