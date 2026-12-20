import { Schema } from "effect";

/**
 * One point of a time series: when its Interval starts, the Statistic, and
 * how many Page Views it summarises.
 */
export const TimeseriesPoint = Schema.Struct({
  intervalStart: Schema.DateTimeUtcFromMillis,
  p75: Schema.Number,
  pageViews: Schema.Number,
});
export type TimeseriesPoint = typeof TimeseriesPoint.Type;
