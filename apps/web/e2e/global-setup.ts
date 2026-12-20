import { NodeServices } from "@effect/platform-node";
import { ClickhouseClient } from "@effect/sql-clickhouse";
import { createUser } from "@rum/access";
import { ClickHouseLive, migrate as migrateClickHouse } from "@rum/clickhouse";
import { PostgresLive, migrate as migratePostgres } from "@rum/postgres";
import { createSite } from "@rum/site";
import {
  clickHouseEnv,
  postgresEnv,
  startClickHouse,
  startPostgres,
} from "@rum/test-databases";
import { ConfigProvider, Effect, Layer, Redacted } from "effect";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { admin } from "./admin.ts";
import { clickHouseContainerEnv, site } from "./site.ts";

const appDirectory = fileURLToPath(new URL("..", import.meta.url));

/** A port nothing listens on right now, so parallel runs never collide. */
const freePort = async () => {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  server.close();
  if (address === null || typeof address === "string") {
    throw new Error("Expected a TCP address");
  }
  return address.port;
};

// Poll every quarter second for up to a minute while the dev server starts.
const startupPollInterval = 250;
const startupPollAttempts = 240;

const waitUntilUp = async (url: string) => {
  for (let attempt = 0; attempt < startupPollAttempts; attempt++) {
    try {
      await fetch(url, { redirect: "manual" });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, startupPollInterval));
    }
  }
  throw new Error(`${url} did not start`);
};

const hour = 3_600_000;

/** Hard Navigations of one Site over the last three days, a few per hour. */
const pageViews = (siteId: string, now: number) =>
  Array.from({ length: 72 * 3 }, (_, index) => ({
    site: siteId,
    page_view_id: randomUUID(),
    seq: 1,
    start_time: String((now - (index / 3) * hour - 60_000) / 1000),
    hostname: "shop.example.com",
    path: "/",
    navigation_type: "navigate",
    lcp: 1_200 + (index % 7) * 150,
  }));

/**
 * Starts a throwaway Postgres with the first Admin and a Site in it, and a
 * throwaway ClickHouse with that Site's Page Views, then the dashboard
 * against both on a free port. The specs read the dashboard's URL from
 * `WEB_URL`, which the workers inherit.
 */
// oxlint-disable-next-line import/no-default-export -- Playwright requires it
export default async function globalSetup() {
  const [postgres, clickHouse] = await Promise.all([
    startPostgres(),
    startClickHouse(),
  ]);
  const env = { ...postgresEnv(postgres), ...clickHouseEnv(clickHouse) };
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* migratePostgres;
      yield* migrateClickHouse.pipe(Effect.provide(ClickHouseLive));
      yield* createUser({
        email: admin.email,
        password: Redacted.make(admin.password),
        role: "admin",
      });
      const created = yield* createSite({
        name: site.name,
        hostnamePatterns: ["shop.example.com"],
      });
      const clickhouse = yield* ClickhouseClient.ClickhouseClient;
      yield* clickhouse.insertQuery({
        table: "page_view",
        values: pageViews(created.id, Date.now()),
      });
    }).pipe(
      Effect.provide([
        // Postgres last, so it is the generic SqlClient; ClickHouse is
        // reached through ClickhouseClient, or provided on its own.
        Layer.mergeAll(ClickHouseLive, PostgresLive).pipe(
          Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnv({ env }))),
        ),
        NodeServices.layer,
      ]),
    ),
  );
  process.env[clickHouseContainerEnv] = clickHouse.getId();

  const port = await freePort();
  const web = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "dev",
      "--port",
      String(port),
      "--strictPort",
      "--host",
      "127.0.0.1",
    ],
    { cwd: appDirectory, env: { ...process.env, ...env }, stdio: "inherit" },
  );
  const url = `http://127.0.0.1:${port}`;
  await waitUntilUp(url);
  process.env["WEB_URL"] = url;

  return async () => {
    web.kill();
    await Promise.all([postgres.stop(), clickHouse.stop()]);
  };
}
