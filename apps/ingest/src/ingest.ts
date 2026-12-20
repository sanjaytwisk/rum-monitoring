import { Layer } from "effect";
import { HttpRouter } from "effect/http";
import { PrometheusMetrics } from "effect/observability";
import { BeaconRoute } from "./beacon-route.ts";
import { HealthRoutes } from "./health-routes.ts";
import { PageViewBuffer } from "./page-view-buffer.ts";
import { SiteCache } from "./site-cache.ts";
import { Telemetry } from "./telemetry.ts";

/**
 * The ingest HTTP app. Needs an `HttpServer`, a ClickHouse client, a
 * Postgres client and `GeoIp`.
 */
export const Ingest = HttpRouter.serve(
  Layer.mergeAll(BeaconRoute, HealthRoutes, PrometheusMetrics.layerHttp()),
  {
    // Logs are per batch and per error, never per Beacon (ADR 0012).
    disableLogger: true,
  },
).pipe(Layer.provide([PageViewBuffer.layer, SiteCache.layer, Telemetry]));
