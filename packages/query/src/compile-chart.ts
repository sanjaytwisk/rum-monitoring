import type { Site } from "@rum/site";
import { DateTime } from "effect";
import type { ChartDefinition, Interval, Metric } from "./chart-definition.ts";

/** What a Chart definition asks of one Site's Page Views, fully resolved. */
export interface CompiledChart {
  readonly site: Site["id"];
  readonly timeZone: Site["timeZone"];
  readonly metric: Metric;
  readonly interval: Interval;
  /** Inclusive: the start of the Period's first Interval. */
  readonly from: DateTime.Utc;
  /** Exclusive: now, inside the Period's last Interval. */
  readonly to: DateTime.Utc;
}

const intervalsPerDay = { hour: 24, day: 1 } satisfies Record<Interval, number>;

/**
 * Resolves a Chart definition for a Site at a moment. The Interval is the
 * Chart's own or is picked from the Period's length (hourly up to 2 days,
 * daily beyond; ADR 0009). The Period holds whole Intervals in the Site's
 * time zone, the last being the current one: the last 7 days are today and
 * the 6 days before it, from midnight.
 */
export const compileChart = (
  site: Pick<Site, "id" | "timeZone">,
  chart: ChartDefinition,
  now: DateTime.Utc,
): CompiledChart => {
  const interval =
    chart.view.interval ?? (chart.period.days <= 2 ? "hour" : "day");
  const intervals = chart.period.days * intervalsPerDay[interval];
  // A Site's time zone is decoded as one the runtime knows, so this holds.
  const local = DateTime.setZoneNamedUnsafe(now, site.timeZone);
  const first = DateTime.subtract(
    local,
    interval === "hour" ? { hours: intervals - 1 } : { days: intervals - 1 },
  );
  return {
    site: site.id,
    timeZone: site.timeZone,
    metric: chart.metric,
    interval,
    from: DateTime.toUtc(DateTime.startOf(first, interval)),
    to: now,
  };
};
