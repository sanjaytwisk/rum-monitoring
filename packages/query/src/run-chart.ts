import { ClickhouseClient } from "@effect/sql-clickhouse";
import type { Site } from "@rum/site";
import { DateTime, Duration, Effect, Schema } from "effect";
import type { ChartDefinition, Interval } from "./chart-definition.ts";

/** One point of a time series: the Statistic and the Page Views behind it. */
export const TimeseriesPoint = Schema.Struct({
  intervalStart: Schema.DateTimeUtcFromMillis,
  p75: Schema.Number,
  pageViews: Schema.Number,
});
export type TimeseriesPoint = typeof TimeseriesPoint.Type;

const decodePoints = Schema.decodeUnknownEffect(Schema.Array(TimeseriesPoint));

/** The ClickHouse parameter type of a start_time bound. */
const dateTime = "DateTime64(3, 'UTC')";

/** The ClickHouse text of an instant, as a DateTime64(3, 'UTC') reads it. */
const clickHouseTime = (instant: DateTime.Utc) =>
  DateTime.formatIso(instant).replace("T", " ").replace("Z", "");

/** The Interval a Chart uses: its own, or one picked from its Period's length. */
const intervalOf = (chart: ChartDefinition): Interval =>
  chart.view.interval ?? (chart.period.days <= 2 ? "hour" : "day");

const startOfInterval = {
  hour: "toStartOfHour",
  day: "toStartOfDay",
} satisfies Record<Interval, string>;

/**
 * Compiles a Chart definition for one Site to ClickHouse SQL and runs it,
 * returning one point per Interval that has Page Views, oldest first. Only
 * Hard Navigations count, and each Page View is read from its newest Beacon.
 */
export const runChart = Effect.fn("runChart")(function* (
  site: Pick<Site, "id" | "timeZone">,
  chart: ChartDefinition,
) {
  const sql = yield* ClickhouseClient.ClickhouseClient;
  const now = yield* DateTime.now;
  const from = sql.param(
    dateTime,
    clickHouseTime(
      DateTime.subtractDuration(now, Duration.days(chart.period.days)),
    ),
  );
  const to = sql.param(dateTime, clickHouseTime(now));
  const metric = sql(chart.metric);
  const startOf = sql.literal(startOfInterval[intervalOf(chart)]);
  const timeZone = sql.param("String", site.timeZone);
  // start_date repeats the start_time range so the sort key prunes granules
  // (bench/storage-spike). Intervals start in the Site's time zone.
  const rows = yield* sql`
    SELECT
        toUnixTimestamp64Milli(toDateTime64(${startOf}(start_time, ${timeZone}), 3)) AS intervalStart,
        quantileDD(0.01, 0.75)(${metric}) AS p75,
        toUInt32(count()) AS pageViews
    FROM page_view FINAL
    WHERE site = ${sql.param("UUID", site.id)}
      AND start_date BETWEEN toDate(${from}) AND toDate(${to})
      AND start_time >= ${from}
      AND start_time < ${to}
      AND navigation_type IN ('navigate', 'reload', 'back_forward')
      AND ${metric} IS NOT NULL
    GROUP BY intervalStart
    ORDER BY intervalStart
  `;
  return yield* decodePoints(rows);
});
