import { ClickhouseClient } from "@effect/sql-clickhouse";
import type { Site } from "@rum/site";
import { DateTime, Effect, Schema } from "effect";
import type { ChartDefinition, Interval } from "./chart-definition.ts";
import { compileChart } from "./compile-chart.ts";
import { TimeseriesPoint } from "./timeseries-point.ts";

const decodePoints = Schema.decodeUnknownEffect(Schema.Array(TimeseriesPoint));

/** The ClickHouse type of start_time, which its bounds are passed as. */
const startTimeType = "DateTime64(3, 'UTC')";

/** The ClickHouse text of an instant, as a DateTime64(3, 'UTC') reads it. */
const clickHouseTime = (instant: DateTime.Utc) =>
  DateTime.formatIso(instant).replace("T", " ").replace("Z", "");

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
  const compiled = compileChart(site, chart, yield* DateTime.now);
  const from = sql.param(startTimeType, clickHouseTime(compiled.from));
  const to = sql.param(startTimeType, clickHouseTime(compiled.to));
  const metric = sql(compiled.metric);
  const startOf = sql.literal(startOfInterval[compiled.interval]);
  const timeZone = sql.param("String", compiled.timeZone);
  // start_date repeats the start_time range so the sort key prunes granules
  // (bench/storage-spike). Intervals start in the Site's time zone. Filters on
  // columns outside the sort key stay after FINAL, whatever the server default.
  const rows = yield* sql`
    SELECT
        toUnixTimestamp64Milli(toDateTime64(${startOf}(start_time, ${timeZone}), 3)) AS intervalStart,
        quantileDD(0.01, 0.75)(${metric}) AS p75,
        toUInt32(count()) AS pageViews
    FROM page_view FINAL
    WHERE site = ${sql.param("UUID", compiled.site)}
      AND start_date BETWEEN toDate(${from}) AND toDate(${to})
      AND start_time >= ${from}
      AND start_time < ${to}
      AND navigation_type IN ('navigate', 'reload', 'back_forward')
      AND ${metric} IS NOT NULL
    GROUP BY intervalStart
    ORDER BY intervalStart
  `.pipe(sql.withClickhouseSettings({ optimize_move_to_prewhere_if_final: 0 }));
  return yield* decodePoints(rows);
});
