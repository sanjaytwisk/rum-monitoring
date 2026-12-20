import { Schema } from "effect";

/** The built-in Metrics a Chart can show: the Web Vitals, in ms (CLS unitless). */
export const Metric = Schema.Literals(["lcp", "inp", "cls", "fcp", "ttfb"]);
export type Metric = typeof Metric.Type;

/** How a Metric is summarised. Only p75 so far. */
export const Statistic = Schema.Literal("p75");

/** A Period relative to now: the last `days` days, up to 90. */
export const Period = Schema.Struct({
  type: Schema.Literal("relative"),
  days: Schema.Int.pipe(
    Schema.check(Schema.isBetween({ minimum: 1, maximum: 90 })),
  ),
});
export type Period = typeof Period.Type;

/** The length of one time step. Picked from the Period when left out. */
export const Interval = Schema.Literals(["hour", "day"]);
export type Interval = typeof Interval.Type;

/** A time series with one point per Interval. */
export const TimeseriesView = Schema.Struct({
  type: Schema.Literal("timeseries"),
  interval: Schema.optionalKey(Interval),
});

/**
 * Everything a Chart asks of Page View data (ADR 0009), in its first, narrow
 * form: one Metric under one Statistic, over a Period, as a time series.
 */
export const ChartDefinition = Schema.Struct({
  metric: Metric,
  statistic: Statistic,
  period: Period,
  view: TimeseriesView,
});
export type ChartDefinition = typeof ChartDefinition.Type;
