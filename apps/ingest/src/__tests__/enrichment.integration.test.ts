import { assert, it } from "@effect/vitest";
import { createSite, type Site } from "@rum/site";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { beforeAll } from "vitest";
import {
  beacon as beaconFor,
  chromeOnMac,
  eventually,
  exampleOrigin,
  ingest,
  postgres,
  rejected,
  send,
  startDatabases,
  storedPageView,
  testCountries,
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

const beacon = (pageViewId: string, fields: Partial<BeaconJson> = {}) =>
  beaconFor(site.key, pageViewId, 1, fields);

const googlebot =
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.204 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const safariOnIPhone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

/** Sends one Beacon from this browser and IP, and reads its stored row. */
const storedFrom = (
  headers: Record<string, string>,
  fields: Partial<BeaconJson> = {},
) =>
  Effect.gen(function* () {
    const id = crypto.randomUUID();
    assert.strictEqual(
      yield* send(beacon(id, fields), exampleOrigin, headers),
      204,
    );
    yield* TestClock.adjust("1 second");
    const [row] = yield* eventually(
      storedPageView(id),
      (rows) => rows.length > 0,
    );
    return row;
  });

it.effect(
  "stores the browser, OS, device type and country of a desktop visitor",
  () =>
    Effect.gen(function* () {
      const row = yield* storedFrom({
        "user-agent": chromeOnMac,
        "x-forwarded-for": testCountries.netherlands,
      });

      assert.deepInclude(row, {
        browser: "Chrome",
        os: "macOS",
        device_type: "desktop",
        country: "NL",
      });
    }).pipe(Effect.provide(ingest(env))),
);

it.effect(
  "stores the browser, OS, device type and country of a mobile visitor",
  () =>
    Effect.gen(function* () {
      const row = yield* storedFrom({
        "user-agent": safariOnIPhone,
        "x-forwarded-for": testCountries.germany,
      });

      assert.deepInclude(row, {
        browser: "Safari",
        os: "iOS",
        device_type: "mobile",
        country: "DE",
      });
    }).pipe(Effect.provide(ingest(env))),
);

it.effect(
  "answers a bot's Beacon like any other, but counts it and stores nothing",
  () =>
    Effect.gen(function* () {
      const before = yield* rejected("bot");
      const id = crypto.randomUUID();

      const status = yield* send(beacon(id), exampleOrigin, {
        "user-agent": googlebot,
      });

      assert.strictEqual(status, 204);
      assert.strictEqual(yield* rejected("bot"), before + 1);
      yield* TestClock.adjust("1 second");
      // A real visitor's Beacon sent after the bot's is written in the same or
      // a later batch, so once it is stored the bot's would be too.
      yield* storedFrom({});
      assert.deepStrictEqual(yield* storedPageView(id), []);
    }).pipe(Effect.provide(ingest(env))),
);

it.effect("stores [email] in place of each email address in the path", () =>
  Effect.gen(function* () {
    const paths = {
      "/account/jane.doe+shop@example.co.uk/orders": "/account/[email]/orders",
      "/unsubscribe/JANE%40Example.COM": "/unsubscribe/[email]",
      "/share/a@example.com,b@example.org": "/share/[email],[email]",
      "/@jane/posts": "/@jane/posts",
      "/maps/@52.37,4.89,12z": "/maps/@52.37,4.89,12z",
    };

    for (const [sent, stored] of Object.entries(paths)) {
      const row = yield* storedFrom({}, { path: sent });
      assert.strictEqual(row?.["path"], stored, sent);
    }
  }).pipe(Effect.provide(ingest(env))),
);

it.effect(
  "stores no IP address, User-Agent string or query string in any column",
  () =>
    Effect.gen(function* () {
      const ip = testCountries.netherlands;
      // A Collector that failed to strip the query string and fragment.
      const path = "/checkout?token=s3cr3t&email=jane%40example.com#step-2";

      const row = yield* storedFrom(
        { "user-agent": safariOnIPhone, "x-forwarded-for": ip },
        { path },
      );

      assert.strictEqual(row?.["path"], "/checkout");
      for (const [column, value] of Object.entries(row ?? {})) {
        const stored = String(value);
        assert.notInclude(stored, ip, column);
        assert.notInclude(stored, safariOnIPhone, column);
        assert.notInclude(stored, "Mozilla", column);
        assert.notInclude(stored, "s3cr3t", column);
        assert.notInclude(stored, "step-2", column);
      }
    }).pipe(Effect.provide(ingest(env))),
);
