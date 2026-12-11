import {
  NodeHttpServer,
  NodeRuntime,
  NodeServices,
} from "@effect/platform-node";
import { ClickHouseLive } from "@rum/clickhouse";
import { PostgresLive } from "@rum/postgres";
import { Config, Layer } from "effect";
import { createServer } from "node:http";
import { GeoIp } from "./geo-ip.ts";
import { Ingest } from "./ingest.ts";

const HttpServerLive = NodeHttpServer.layerConfig(createServer, {
  port: Config.Port("INGEST_PORT").pipe(Config.withDefault(3001)),
});

Ingest.pipe(
  Layer.provide([
    HttpServerLive,
    ClickHouseLive,
    PostgresLive,
    GeoIp.layer.pipe(Layer.provide(NodeServices.layer)),
  ]),
  Layer.launch,
  NodeRuntime.runMain,
);
