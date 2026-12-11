import { assert, it } from "@effect/vitest";
import { createSite, type Site } from "@rum/site";
import { Effect } from "effect";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll } from "vitest";
import {
  beacon,
  ingest,
  postgres,
  send,
  startDatabases,
} from "./test-ingest.ts";

let env: Record<string, string>;
let site: Site;

/** A stand-in OTLP receiver: it records the path of every export. */
let receiver: Server;
let receiverUrl: string;
const exported: Array<string> = [];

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

beforeAll(async () => {
  receiver = createServer((request, response) => {
    exported.push(request.url ?? "");
    request.resume();
    request.on("end", () => response.writeHead(200).end("{}"));
  });
  await new Promise<void>((listening) => receiver.listen(0, listening));
  const address = receiver.address();
  if (address === null || typeof address === "string") {
    throw new Error("The receiver is not listening on a TCP port");
  }
  receiverUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  receiver.close();
});

const sendOne = () => send(beacon(site.key, crypto.randomUUID(), 1));

it.effect(
  "exports nothing unless OTEL_EXPORTER_OTLP_ENDPOINT is set, even with per-signal endpoints",
  () =>
    Effect.gen(function* () {
      exported.length = 0;

      yield* sendOne().pipe(
        Effect.provide(
          ingest({
            ...env,
            OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: `${receiverUrl}/v1/traces`,
            OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: `${receiverUrl}/v1/metrics`,
          }),
        ),
      );

      assert.deepStrictEqual(exported, []);
    }),
);

it.effect(
  "with OTEL_EXPORTER_OTLP_ENDPOINT set, spans, metrics and logs reach the receiver",
  () =>
    Effect.gen(function* () {
      exported.length = 0;

      // Stopping ingest exports what it holds.
      yield* sendOne().pipe(
        Effect.provide(
          ingest({ ...env, OTEL_EXPORTER_OTLP_ENDPOINT: receiverUrl }),
        ),
      );

      assert.includeMembers(exported, [
        "/v1/traces",
        "/v1/metrics",
        "/v1/logs",
      ]);
    }),
);
