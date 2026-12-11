import { Schema } from "effect";
import { HostnamePattern } from "./hostname-pattern.ts";
import { TimeZone } from "./time-zone.ts";

export const SiteId = Schema.String.pipe(
  Schema.check(Schema.isUUID()),
  Schema.brand("SiteId"),
);
export type SiteId = typeof SiteId.Type;

/** What the Collector sends with every Beacon to say which Site it is for. */
export const SiteKey = Schema.NonEmptyString.pipe(Schema.brand("SiteKey"));
export type SiteKey = typeof SiteKey.Type;

/** A website being monitored, as stored in Postgres. */
export const Site = Schema.Struct({
  id: SiteId,
  name: Schema.NonEmptyString,
  key: SiteKey,
  /** Where the Site's days and weeks start. */
  timeZone: TimeZone,
  /** The hostnames its Beacons may come from: at least one. */
  hostnamePatterns: Schema.Array(HostnamePattern).pipe(
    Schema.check(Schema.isMinLength(1)),
  ),
});
export type Site = typeof Site.Type;
