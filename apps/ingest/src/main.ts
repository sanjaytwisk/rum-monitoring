import { NodeHttpServer, NodeRuntime } from "@effect/platform-node";
import { ClickHouseLive } from "@rum/clickhouse";
import { Config, Layer } from "effect";
import { createServer } from "node:http";
import { Ingest } from "./ingest.ts";

const HttpServerLive = NodeHttpServer.layerConfig(createServer, {
  port: Config.Port("INGEST_PORT").pipe(Config.withDefault(3001)),
});

Ingest.pipe(
  Layer.provide([HttpServerLive, ClickHouseLive]),
  Layer.launch,
  NodeRuntime.runMain,
);
