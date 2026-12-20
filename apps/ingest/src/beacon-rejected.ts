import { Data, Effect, Metric } from "effect";
import { HttpServerResponse } from "effect/http";

/** Every reason ingest turns a Beacon away. */
const rejectionReasons = [
  "too_large",
  "invalid",
  "unknown_site_key",
  "origin_not_allowed",
  "bot",
] as const;

/** Why ingest turned a Beacon away. */
export type RejectionReason = (typeof rejectionReasons)[number];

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

/** Shows every reason on `/metrics` from the start, not from its first Beacon. */
export const registerRejectionReasons = Effect.forEach(
  rejectionReasons,
  (reason) => Metric.value(Metric.withAttributes(beaconsRejected, { reason })),
  { discard: true },
);

/** Counts the rejection and answers it with an empty response. */
export const respondToRejection = ({ reason }: BeaconRejected) =>
  Metric.update(Metric.withAttributes(beaconsRejected, { reason }), 1).pipe(
    Effect.as(HttpServerResponse.empty({ status: statusByReason[reason] })),
  );
