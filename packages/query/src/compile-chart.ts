import type { Site } from "@rum/site";
import { DateTime, Duration } from "effect";
import type { ChartDefinition, Interval, Metric } from "./chart-definition.ts";

/** What a Chart definition asks of one Site's Page Views, fully resolved. */
export interface CompiledChart {
  readonly site: Site["id"];
  readonly timeZone: Site["timeZone"];
  readonly metric: Metric;
  readonly interval: Interval;
  /** Inclusive. */
  readonly from: DateTime.Utc;
  /** Exclusive. */
  readonly to: DateTime.Utc;
}

/**
 * Resolves a Chart definition for a Site at a moment: the Period becomes two
 * instants, and the Interval is the Chart's own or is picked from the
 * Period's length (hourly up to 2 days, daily beyond; ADR 0009).
 */
export const compileChart = (
  site: Pick<Site, "id" | "timeZone">,
  chart: ChartDefinition,
  now: DateTime.Utc,
): CompiledChart => ({
  site: site.id,
  timeZone: site.timeZone,
  metric: chart.metric,
  interval: chart.view.interval ?? (chart.period.days <= 2 ? "hour" : "day"),
  from: DateTime.subtractDuration(now, Duration.days(chart.period.days)),
  to: now,
});
