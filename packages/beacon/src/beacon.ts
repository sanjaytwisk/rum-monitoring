import { Schema } from "effect";

/** Random per Page View, the same in all of its Beacons. */
export const PageViewId = Schema.String.pipe(
  Schema.check(Schema.isUUID()),
  Schema.brand("PageViewId"),
);
export type PageViewId = typeof PageViewId.Type;

/**
 * The Session a Page View belongs to: the random id in the Collector's
 * `_rum_s` cookie, which exists only after `consent(true)` (ADR 0006).
 */
export const SessionId = Schema.String.pipe(
  Schema.check(Schema.isUUID()),
  Schema.brand("SessionId"),
);
export type SessionId = typeof SessionId.Type;

const NonNegative = Schema.Finite.pipe(
  Schema.check(Schema.isGreaterThanOrEqualTo(0)),
);

/**
 * One message from the Collector to ingest, carrying everything known about a
 * Page View so far (ADR 0004). This schema is the only definition of its
 * shape: ingest decodes with it, and the Collector uses `import type` only,
 * building `typeof Beacon.Encoded` (plain strings, no brands).
 */
export const Beacon = Schema.Struct({
  /** The Site's key, as given to the Collector's init call. */
  siteKey: Schema.NonEmptyString,
  pageViewId: PageViewId,
  /** Rises with every Beacon of a Page View; the highest one wins. */
  seq: Schema.Int.pipe(
    Schema.check(Schema.isBetween({ minimum: 1, maximum: 2 ** 32 - 1 })),
  ),
  /** When the Page View started, in epoch milliseconds from the browser. */
  startTime: Schema.Int.pipe(Schema.check(Schema.isGreaterThanOrEqualTo(0))),
  hostname: Schema.String,
  /** The path without its query string. */
  path: Schema.String,
  /** How the page was loaded. */
  navigationType: Schema.Literals(["navigate", "reload", "back_forward"]),
  /** Only when the visitor consented before the Page View's first Beacon. */
  sessionId: Schema.optionalKey(SessionId),
  /** Largest Contentful Paint, ms. */
  lcp: Schema.optionalKey(NonNegative),
  /** Interaction to Next Paint, ms. */
  inp: Schema.optionalKey(NonNegative),
  /** Cumulative Layout Shift, unitless. */
  cls: Schema.optionalKey(NonNegative),
  /** First Contentful Paint, ms. */
  fcp: Schema.optionalKey(NonNegative),
  /** Time to First Byte, ms. */
  ttfb: Schema.optionalKey(NonNegative),
});

export type Beacon = typeof Beacon.Type;
