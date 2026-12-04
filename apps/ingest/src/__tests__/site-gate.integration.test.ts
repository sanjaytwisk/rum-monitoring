import { assert, it } from "@effect/vitest";
import { createSite, type Site } from "@rum/site";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { TestClock } from "effect/testing";
import { beforeAll } from "vitest";
import {
  beacon,
  eventually,
  ingest,
  pageView,
  postgres,
  rejected,
  send,
  sendText,
  startDatabases,
} from "./test-ingest.ts";

let env: Record<string, string>;
let shop: Site;
let blog: Site;
const shopOrigin = "https://www.shop.example";

beforeAll(async () => {
  const databases = await startDatabases();
  env = databases.env;
  [shop, blog] = await Effect.runPromise(
    Effect.all([
      createSite({ name: "Shop", hostnamePatterns: ["*.shop.example"] }),
      createSite({ name: "Blog", hostnamePatterns: ["blog.example"] }),
    ]).pipe(Effect.provide(postgres(env))),
  );
  return databases.stop;
});

it.effect(
  "rejects a Beacon for an unknown Site key with 403, and counts it",
  () =>
    Effect.gen(function* () {
      const before = yield* rejected("unknown_site_key");
      const id = crypto.randomUUID();

      const status = yield* send(
        beacon("no-such-key", id, 1),
        "https://www.shop.example",
      );

      assert.strictEqual(status, 403);
      assert.strictEqual(yield* rejected("unknown_site_key"), before + 1);
      yield* TestClock.adjust("1 second");
      assert.deepStrictEqual(yield* pageView(id), []);
    }).pipe(Effect.provide(ingest(env))),
);

it.effect(
  "accepts a Site created while ingest runs once its Site cache refreshes",
  () =>
    Effect.gen(function* () {
      const news = yield* createSite({
        name: "News",
        hostnamePatterns: ["news.example"],
      });
      const sendNews = () =>
        send(beacon(news.key, crypto.randomUUID(), 1), "https://news.example");

      assert.strictEqual(yield* sendNews(), 403);

      yield* TestClock.adjust("30 seconds");
      yield* eventually(sendNews(), (status) => status === 204);
    }).pipe(Effect.provide(ingest(env))),
);

it.effect("stores each Site's Page Views under that Site, never mixed", () =>
  Effect.gen(function* () {
    const [shopView, blogView] = [crypto.randomUUID(), crypto.randomUUID()];

    assert.strictEqual(
      yield* send(beacon(shop.key, shopView, 1), "https://www.shop.example"),
      204,
    );
    assert.strictEqual(
      yield* send(beacon(blog.key, blogView, 1), "https://blog.example"),
      204,
    );
    yield* TestClock.adjust("1 second");

    const [shopRows, blogRows] = [
      yield* eventually(pageView(shopView), (rows) => rows.length > 0),
      yield* eventually(pageView(blogView), (rows) => rows.length > 0),
    ];
    assert.deepStrictEqual(
      [shopRows.map((row) => row["site"]), blogRows.map((row) => row["site"])],
      [[shop.id], [blog.id]],
    );
  }).pipe(Effect.provide(ingest(env))),
);

it.effect(
  "rejects a Beacon whose Origin matches none of its Site's hostname patterns with 403, and counts it",
  () =>
    Effect.gen(function* () {
      const before = yield* rejected("origin_not_allowed");
      const origins = [
        "https://evil.example",
        "https://shop.example", // *.shop.example covers subdomains only
        "https://www.shop.example.evil.example",
        "https://blog.example", // another Site's hostname
        "null",
        undefined,
      ];

      for (const origin of origins) {
        const status = yield* send(
          beacon(shop.key, crypto.randomUUID(), 1),
          origin,
        );
        assert.strictEqual(status, 403, String(origin));
      }

      assert.strictEqual(
        yield* rejected("origin_not_allowed"),
        before + origins.length,
      );
    }).pipe(Effect.provide(ingest(env))),
);

it.effect(
  "rejects a body that is not a valid Beacon with 400, and counts it",
  () =>
    Effect.gen(function* () {
      const before = yield* rejected("invalid");
      const { seq: _, ...withoutSeq } = beacon(
        shop.key,
        crypto.randomUUID(),
        1,
      );

      assert.strictEqual(yield* send(withoutSeq, shopOrigin), 400);
      assert.strictEqual(yield* sendText("not json", shopOrigin), 400);

      assert.strictEqual(yield* rejected("invalid"), before + 2);
    }).pipe(Effect.provide(ingest(env))),
);

it.effect("rejects a body over 64 KiB with 413, and counts it", () =>
  Effect.gen(function* () {
    const before = yield* rejected("too_large");
    const valid = JSON.stringify(beacon(shop.key, crypto.randomUUID(), 1));
    // Still a valid Beacon, padded with whitespace to one byte over 64 KiB.
    const oversized = valid.padEnd(64 * 1024 + 1, " ");

    assert.strictEqual(yield* sendText(oversized, shopOrigin), 413);
    assert.strictEqual(yield* rejected("too_large"), before + 1);
  }).pipe(Effect.provide(ingest(env))),
);

it.effect("accepts a Beacon from any subdomain of a wildcard pattern", () =>
  Effect.gen(function* () {
    for (const origin of [
      "https://www.shop.example",
      "http://checkout.eu.shop.example:8443",
    ]) {
      const status = yield* send(
        beacon(shop.key, crypto.randomUUID(), 1),
        origin,
      );
      assert.strictEqual(status, 204, origin);
    }
  }).pipe(Effect.provide(ingest(env))),
);

// Last: it leaves a malformed Site row behind.
it.effect("still serves every other Site when one Site row is malformed", () =>
  Effect.gen(function* () {
    yield* Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`
        INSERT INTO site (name, time_zone, hostname_patterns)
        VALUES ('Edited by hand', 'Mars/Olympus_Mons', ARRAY['broken.example'])
      `;
    }).pipe(Effect.provide(postgres(env)));

    const status = yield* send(
      beacon(shop.key, crypto.randomUUID(), 1),
      shopOrigin,
    ).pipe(Effect.provide(ingest(env)));

    assert.strictEqual(status, 204);
  }),
);
