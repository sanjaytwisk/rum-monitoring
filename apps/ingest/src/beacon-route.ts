import { Beacon } from "@rum/beacon";
import { Effect, Schema } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import { PageViewBuffer } from "./page-view-buffer.ts";
import { pageViewRow } from "./page-view-row.ts";

const decodeBeacon = Schema.decodeUnknownEffect(Schema.fromJsonString(Beacon));

/**
 * `POST /` with a `text/plain` JSON Beacon, which needs no CORS preflight.
 * Answers `204` once the Beacon is buffered, before it is written.
 */
export const BeaconRoute = HttpRouter.add(
  "POST",
  "/",
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const buffer = yield* PageViewBuffer;
    const beacon = yield* Effect.flatMap(request.text, decodeBeacon);
    yield* buffer.add(pageViewRow(beacon));
    return HttpServerResponse.empty({ status: 204 });
  }).pipe(
    Effect.catch(() =>
      Effect.succeed(HttpServerResponse.empty({ status: 400 })),
    ),
  ),
);
