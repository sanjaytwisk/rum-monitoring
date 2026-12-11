import { NodeServices } from "@effect/platform-node";
import { createUser } from "@rum/access";
import { PostgresLive, migrate } from "@rum/postgres";
import { postgresEnv, startPostgres } from "@rum/test-databases";
import { ConfigProvider, Effect, Layer, Redacted } from "effect";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { admin } from "./admin.ts";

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

/**
 * Starts a throwaway Postgres with the first Admin in it, then the dashboard
 * against it on a free port. The specs read the dashboard's URL from
 * `WEB_URL`, which the workers inherit.
 */
// oxlint-disable-next-line import/no-default-export -- Playwright requires it
export default async function globalSetup() {
  const postgres = await startPostgres();
  const env = postgresEnv(postgres);
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* migrate;
      yield* createUser({
        email: admin.email,
        password: Redacted.make(admin.password),
        role: "admin",
      });
    }).pipe(
      Effect.provide([
        PostgresLive.pipe(
          Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnv({ env }))),
        ),
        NodeServices.layer,
      ]),
    ),
  );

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
    await postgres.stop();
  };
}
