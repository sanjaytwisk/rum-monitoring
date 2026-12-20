import {
  NodeHttpServer,
  NodeRuntime,
  NodeServices,
} from "@effect/platform-node";
import { ClickHouseLive } from "@rum/clickhouse";
import { PostgresLive } from "@rum/postgres";
import { Cause, Config, Effect, Layer, Logger } from "effect";
import { createServer } from "node:http";
import { GeoIp } from "./geo-ip.ts";
import { Ingest } from "./ingest.ts";

const HttpServerLive = NodeHttpServer.layerConfig(createServer, {
  port: Config.Port("INGEST_PORT").pipe(Config.withDefault(3001)),
});

// Every value is read through `Config`, so a missing one stops ingest before
// it serves, with a log line naming it.
Ingest.pipe(
  Layer.provide([
    HttpServerLive,
    ClickHouseLive,
    PostgresLive,
    GeoIp.layer.pipe(Layer.provide(NodeServices.layer)),
  ]),
  Layer.launch,
  Effect.tapCause((cause) =>
    Cause.hasInterruptsOnly(cause)
      ? Effect.void
      : Effect.logError("Ingest stopped", { cause }),
  ),
  // Structured JSON on stdout (ADR 0012), for the failure above too.
  Effect.provide(Logger.layer([Logger.consoleJson])),
  NodeRuntime.runMain({ disableErrorReporting: true }),
);
