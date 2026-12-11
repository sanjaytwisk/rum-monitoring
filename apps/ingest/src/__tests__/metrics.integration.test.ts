import { assert, it } from "@effect/vitest";
import { createSite, type Site } from "@rum/site";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { beforeAll } from "vitest";
import {
  beacon,
  eventually,
  exampleOrigin,
  ingest,
  metrics,
  postgres,
  send,
  sendText,
  startDatabases,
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

const valid = () => beacon(site.key, crypto.randomUUID(), 1);

it.effect("/metrics counts Beacons accepted, and rejected by reason", () =>
  Effect.gen(function* () {
    yield* send(valid());
    yield* send(valid());
    yield* sendText("not json", exampleOrigin);
    yield* send(beacon("no-such-key", crypto.randomUUID(), 1));
    yield* send(valid(), "https://evil.example");
    yield* send(valid(), "https://evil.example");

    const exposed = yield* metrics;
    assert.strictEqual(exposed.get("ingest_beacons_accepted"), 2);
    assert.strictEqual(
      exposed.get('ingest_beacons_rejected{reason="invalid"}'),
      1,
    );
    assert.strictEqual(
      exposed.get('ingest_beacons_rejected{reason="unknown_site_key"}'),
      1,
    );
    assert.strictEqual(
      exposed.get('ingest_beacons_rejected{reason="origin_not_allowed"}'),
      2,
    );
  }).pipe(Effect.provide(ingest(env))),
);

it.effect("past the buffer cap, Beacons are dropped with 503 and counted", () =>
  Effect.gen(function* () {
    const statuses = [
      yield* send(valid()),
      yield* send(valid()),
      yield* send(valid()),
    ];

    assert.deepStrictEqual(statuses, [204, 204, 503]);
    const exposed = yield* metrics;
    assert.strictEqual(exposed.get("ingest_beacons_accepted"), 2);
    assert.strictEqual(exposed.get("ingest_beacons_dropped"), 1);
    assert.strictEqual(exposed.get("ingest_buffer_depth"), 2);
  }).pipe(Effect.provide(ingest({ ...env, INGEST_BUFFER_CAP: "2" }))),
);

it.effect("/metrics times each batch written, and the buffer empties", () =>
  Effect.gen(function* () {
    yield* send(valid());
    yield* send(valid());
    const before = yield* metrics;

    yield* TestClock.adjust("1 second");
    const after = yield* eventually(
      metrics,
      (exposed) => exposed.get(flushCount) === 1,
    );

    assert.strictEqual(before.get("ingest_buffer_depth"), 2);
    assert.strictEqual(before.get(flushCount), 0);
    assert.strictEqual(after.get("ingest_buffer_depth"), 0);
    assert.isDefined(after.get(flushSum));
  }).pipe(Effect.provide(ingest(env))),
);

const flushCount = "ingest_flush_latency_count";
const flushSum = "ingest_flush_latency_sum";

it.effect("/metrics shows every series at zero before any Beacon", () =>
  Effect.gen(function* () {
    const exposed = yield* metrics;
    for (const series of [
      "ingest_beacons_accepted",
      'ingest_beacons_rejected{reason="too_large"}',
      'ingest_beacons_rejected{reason="invalid"}',
      'ingest_beacons_rejected{reason="unknown_site_key"}',
      'ingest_beacons_rejected{reason="origin_not_allowed"}',
      "ingest_beacons_dropped",
      "ingest_buffer_depth",
      flushCount,
    ]) {
      assert.strictEqual(exposed.get(series), 0, series);
    }
  }).pipe(Effect.provide(ingest(env))),
);
