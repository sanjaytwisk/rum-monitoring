import { Data, Effect, Metric } from "effect";
import { HttpServerResponse } from "effect/http";

/** Why ingest turned a Beacon away. */
export type RejectionReason =
  "too_large" | "invalid" | "unknown_site_key" | "origin_not_allowed" | "bot";

/** A Beacon ingest will not store. Counted by reason, never logged (ADR 0012). */
export class BeaconRejected extends Data.TaggedError("BeaconRejected")<{
  readonly reason: RejectionReason;
}> {}

/** Beacons turned away, by `reason`. */
export const beaconsRejected = Metric.counter("ingest_beacons_rejected", {
  description: "Beacons rejected, by reason",
  incremental: true,
});

const statusByReason: Record<RejectionReason, number> = {
  too_large: 413,
  invalid: 400,
  unknown_site_key: 403,
  origin_not_allowed: 403,
  // Answered like any Beacon, so a bot sees nothing different.
  bot: 204,
};

/** Counts the rejection and answers it with an empty response. */
export const respondToRejection = ({ reason }: BeaconRejected) =>
  Metric.update(Metric.withAttributes(beaconsRejected, { reason }), 1).pipe(
    Effect.as(HttpServerResponse.empty({ status: statusByReason[reason] })),
  );
