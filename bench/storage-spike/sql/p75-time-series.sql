-- The M1 Chart query: p75 of one Metric over time for one Site, Hard Navigations only,
-- bucketed by Interval in the Site's time zone, with the Page View count behind every point.
-- The runner replaces the FINAL placeholder with FINAL or nothing, and the bucket placeholder with
-- toStartOfHour (Periods up to 2 days) or toStartOfDay (up to 90 days).
-- start_date repeats the start_time range so the primary key prunes granules: ClickHouse does not
-- derive a start_date range from a start_time predicate on its own.
SELECT
    __BUCKET__(start_time, {tz:String}) AS interval_start,
    quantileDD(0.01, 0.75)({metric:Identifier}) AS p75,
    count({metric:Identifier}) AS page_views
FROM {table:Identifier} __FINAL__
WHERE site = {site:UUID}
  AND start_date BETWEEN toDate({from:DateTime64(3, 'UTC')}) AND toDate({to:DateTime64(3, 'UTC')})
  AND start_time >= {from:DateTime64(3, 'UTC')}
  AND start_time < {to:DateTime64(3, 'UTC')}
  AND navigation_type IN ('navigate', 'reload', 'back_forward')
GROUP BY interval_start
ORDER BY interval_start
