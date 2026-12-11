import { Layer } from "effect";
import { HttpRouter } from "effect/http";
import { BeaconRoute } from "./beacon-route.ts";
import { PageViewBuffer } from "./page-view-buffer.ts";
import { SiteCache } from "./site-cache.ts";

/**
 * The ingest HTTP app. Needs an `HttpServer`, a ClickHouse client, a
 * Postgres client and `GeoIp`.
 */
export const Ingest = HttpRouter.serve(BeaconRoute, {
  // Logs are per batch and per error, never per Beacon (ADR 0012).
  disableLogger: true,
}).pipe(Layer.provide([PageViewBuffer.layer, SiteCache.layer]));
