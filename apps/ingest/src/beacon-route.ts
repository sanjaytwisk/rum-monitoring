import { Beacon } from "@rum/beacon";
import { matchesHostname } from "@rum/site";
import { ByteSize, Effect, Layer, Metric, Option, Schema } from "effect";
import {
  HttpIncomingMessage,
  HttpMiddleware,
  HttpRouter,
  HttpServerError,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";
import { IpNetwork } from "effect/net";
import {
  BeaconRejected,
  registerRejectionReasons,
  respondToRejection,
} from "./beacon-rejected.ts";
import { GeoIp } from "./geo-ip.ts";
import { originHostname } from "./origin-hostname.ts";
import { PageViewBuffer } from "./page-view-buffer.ts";
import { pageViewRow } from "./page-view-row.ts";
import { SiteCache } from "./site-cache.ts";
import { parseUserAgent } from "./user-agent.ts";

/** Beacons buffered for writing. */
export const beaconsAccepted = Metric.counter("ingest_beacons_accepted", {
  description: "Beacons accepted and buffered for writing",
  incremental: true,
});

const decodeBeacon = Schema.decodeUnknownEffect(Schema.fromJsonString(Beacon));

/** The body as text, read no further than 64 KiB (ADR 0003). */
const readBody = (request: HttpServerRequest.HttpServerRequest) =>
  request.text.pipe(
    Effect.provideService(
      HttpIncomingMessage.MaxBodySize,
      ByteSize.kibibytes(64),
    ),
    Effect.mapError(
      ({ reason }) =>
        new BeaconRejected({
          reason:
            reason instanceof HttpServerError.RequestParseError &&
            reason.reason === "BodyTooLarge"
              ? "too_large"
              : "invalid",
        }),
    ),
  );

/**
 * The proxies whose `X-Forwarded-For` ingest believes: loopback and private
 * networks, where Caddy reaches ingest (ADR 0011). Anyone else's header is
 * ignored, and the connection's own address is the visitor's.
 */
const trustedProxies = [
  "127.0.0.0/8",
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "::1/128",
  "fc00::/7",
].map(IpNetwork.fromStringUnsafe);

/**
 * `POST /` with a `text/plain` JSON Beacon, which needs no CORS preflight.
 * Answers `204` once the Beacon is buffered, before it is written, and an
 * empty 4xx for a Beacon it rejects.
 */
const route = HttpRouter.add(
  "POST",
  "/",
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const sites = yield* SiteCache;
    const buffer = yield* PageViewBuffer;
    const geoIp = yield* GeoIp;

    const body = yield* readBody(request);
    const beacon = yield* decodeBeacon(body).pipe(
      Effect.mapError(() => new BeaconRejected({ reason: "invalid" })),
    );
    const site = yield* Effect.flatMap(sites.find(beacon.siteKey), (found) =>
      Effect.fromOption(found),
    ).pipe(
      Effect.mapError(() => new BeaconRejected({ reason: "unknown_site_key" })),
    );
    const fromAllowedHostname = Option.exists(
      originHostname(request.headers["origin"]),
      (hostname) => matchesHostname(site.hostnamePatterns, hostname),
    );
    if (!fromAllowedHostname) {
      return yield* new BeaconRejected({ reason: "origin_not_allowed" });
    }

    // Enrichment reads the User-Agent and IP address here and keeps only
    // what it derives from them (ADR 0003, ADR 0006).
    const userAgent = parseUserAgent(request.headers["user-agent"]);
    if (userAgent.isBot) {
      return yield* new BeaconRejected({ reason: "bot" });
    }
    const country = Option.flatMap(request.remoteAddress, geoIp.country);

    yield* buffer.add(pageViewRow(site.id, beacon, { ...userAgent, country }));
    yield* Metric.update(beaconsAccepted, 1);
    return HttpServerResponse.empty({ status: 204 });
  }).pipe(
    Effect.catchTag("BeaconRejected", respondToRejection),
    // Dropped and counted by the buffer; nothing to say beyond the status.
    Effect.catchTag("BufferFull", () =>
      Effect.succeed(HttpServerResponse.empty({ status: 503 })),
    ),
    HttpMiddleware.xForwardedHeaders({ trustedProxies }),
  ),
);

/**
 * The Beacon endpoint (see `route`), with its counters on `/metrics` from the
 * start.
 */
export const BeaconRoute = Layer.merge(
  route,
  Layer.effectDiscard(
    Effect.andThen(Metric.value(beaconsAccepted), registerRejectionReasons),
  ),
);
