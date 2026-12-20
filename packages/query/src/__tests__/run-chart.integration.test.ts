import { NodeServices } from "@effect/platform-node";
import { ClickhouseClient } from "@effect/sql-clickhouse";
import { assert, layer } from "@effect/vitest";
import { ClickHouseLive, migrate } from "@rum/clickhouse";
import { SiteId } from "@rum/site";
import { clickHouseEnv, startClickHouse } from "@rum/test-databases";
import { ConfigProvider, DateTime, Effect, Layer } from "effect";
import { TestClock } from "effect/testing";
import { randomUUID } from "node:crypto";
import { type ChartDefinition, runChart } from "../index.ts";

/**
 * A migrated, throwaway ClickHouse for this file, with merges stopped so a
 * Page View's Beacons stay in separate parts until a query reads them.
 */
const TestClickHouse = Layer.unwrap(
  Effect.acquireRelease(Effect.promise(startClickHouse), (clickHouse) =>
    Effect.promise(() => clickHouse.stop()),
  ).pipe(
    Effect.map((clickHouse) =>
      ClickHouseLive.pipe(
        Layer.tap((services) =>
          Effect.gen(function* () {
            yield* migrate;
            const clickhouse = yield* ClickhouseClient.ClickhouseClient;
            yield* clickhouse`SYSTEM STOP MERGES page_view`.pipe(
              clickhouse.asCommand,
            );
          }).pipe(Effect.provide(services), Effect.provide(NodeServices.layer)),
        ),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: clickHouseEnv(clickHouse) }),
          ),
        ),
      ),
    ),
  ),
);

/** Every test runs at this moment, so Periods end here. */
const now = "2026-12-10T12:00:00Z";

const newSite = (timeZone = "UTC") => ({
  id: SiteId.make(randomUUID()),
  timeZone,
});

interface Seeded {
  readonly at: string;
  readonly lcp: number | null;
  readonly navigationType?: string;
  readonly pageViewId?: string;
  readonly seq?: number;
}

/** Writes one Beacon row per entry, in one insert (one part). */
const seed = (site: SiteId, rows: ReadonlyArray<Seeded>) =>
  Effect.gen(function* () {
    const clickhouse = yield* ClickhouseClient.ClickhouseClient;
    yield* clickhouse.insertQuery({
      table: "page_view",
      values: rows.map((row) => ({
        site,
        page_view_id: row.pageViewId ?? randomUUID(),
        seq: row.seq ?? 1,
        start_time: String(Date.parse(row.at) / 1000),
        hostname: "www.example.com",
        path: "/",
        navigation_type: row.navigationType ?? "navigate",
        lcp: row.lcp,
      })),
    });
  });

const times = <A>(n: number, row: A): ReadonlyArray<A> =>
  Array.from({ length: n }, () => row);

const lcpChart = (
  days: number,
  interval?: "hour" | "day",
): ChartDefinition => ({
  metric: "lcp",
  statistic: "p75",
  period: { type: "relative", days },
  view:
    interval === undefined
      ? { type: "timeseries" }
      : { type: "timeseries", interval },
});

/** Runs the Chart at `now`, with interval starts as ISO strings. */
const run = (site: ReturnType<typeof newSite>, chart: ChartDefinition) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(Date.parse(now));
    const points = yield* runChart(site, chart);
    return points.map((point) => ({
      ...point,
      intervalStart: DateTime.formatIso(point.intervalStart),
    }));
  });

/** Whether `actual` is within quantileDD's 1% relative error of `exact`. */
const assertNear = (actual: number | undefined, exact: number) => {
  assert.isDefined(actual);
  assert.isAtMost(Math.abs((actual ?? 0) - exact) / exact, 0.01);
};

layer(TestClickHouse, { timeout: "2 minutes" })("runChart", (it) => {
  it.effect(
    "returns the p75 and exact Page View count of each Interval, in order, from each Page View's newest Beacon",
    () =>
      Effect.gen(function* () {
        const site = newSite();
        const replaced = randomUUID();
        yield* seed(site.id, [
          ...times(3, { at: "2026-12-09T08:00:00Z", lcp: 2_000 }),
          {
            at: "2026-12-09T09:00:00Z",
            lcp: 9_000,
            pageViewId: replaced,
            seq: 1,
          },
        ]);
        yield* seed(site.id, [
          ...times(70, { at: "2026-12-08T10:00:00Z", lcp: 1_000 }),
          ...times(30, { at: "2026-12-08T11:00:00Z", lcp: 3_000 }),
          // No LCP yet: there is nothing to summarise for it.
          { at: "2026-12-08T12:00:00Z", lcp: null },
        ]);
        // The same Page View's newer Beacon, in a part of its own.
        yield* seed(site.id, [
          {
            at: "2026-12-09T09:00:00Z",
            lcp: 2_000,
            pageViewId: replaced,
            seq: 2,
          },
        ]);

        const points = yield* run(site, lcpChart(7));

        assert.deepStrictEqual(
          points.map(({ intervalStart, pageViews }) => ({
            intervalStart,
            pageViews,
          })),
          [
            { intervalStart: "2026-12-08T00:00:00.000Z", pageViews: 100 },
            { intervalStart: "2026-12-09T00:00:00.000Z", pageViews: 4 },
          ],
        );
        assertNear(points[0]?.p75, 3_000);
        assertNear(points[1]?.p75, 2_000);
      }),
  );

  it.effect("counts only Hard Navigations", () =>
    Effect.gen(function* () {
      const site = newSite();
      const at = "2026-12-09T08:00:00Z";
      yield* seed(
        site.id,
        [
          "navigate",
          "reload",
          "back_forward",
          "bfcache_restore",
          "prerender",
          "soft_navigation",
        ].map((navigationType) => ({ at, lcp: 1_000, navigationType })),
      );

      const points = yield* run(site, lcpChart(7));

      assert.deepStrictEqual(
        points.map((point) => point.pageViews),
        [3],
      );
    }),
  );

  it.effect("never includes another Site's Page Views", () =>
    Effect.gen(function* () {
      const site = newSite();
      const other = newSite();
      yield* seed(site.id, [{ at: "2026-12-09T08:00:00Z", lcp: 1_000 }]);
      yield* seed(other.id, [
        ...times(5, { at: "2026-12-09T08:00:00Z", lcp: 1_000 }),
        { at: "2026-12-07T08:00:00Z", lcp: 1_000 },
      ]);

      const points = yield* run(site, lcpChart(7));

      assert.deepStrictEqual(
        points.map(({ intervalStart, pageViews }) => ({
          intervalStart,
          pageViews,
        })),
        [{ intervalStart: "2026-12-09T00:00:00.000Z", pageViews: 1 }],
      );
    }),
  );

  it.effect("picks hourly Intervals up to 2 days and daily up to 90", () =>
    Effect.gen(function* () {
      const site = newSite();
      yield* seed(site.id, [
        { at: "2026-12-10T10:15:00Z", lcp: 1_000 },
        { at: "2026-12-10T11:45:00Z", lcp: 1_000 },
        { at: "2026-09-20T08:00:00Z", lcp: 1_000 },
        // Before the longest Period.
        { at: "2026-09-10T08:00:00Z", lcp: 1_000 },
      ]);
      const starts = (chart: ChartDefinition) =>
        run(site, chart).pipe(
          Effect.map((points) => points.map((point) => point.intervalStart)),
        );

      assert.deepStrictEqual(yield* starts(lcpChart(2)), [
        "2026-12-10T10:00:00.000Z",
        "2026-12-10T11:00:00.000Z",
      ]);
      assert.deepStrictEqual(yield* starts(lcpChart(3)), [
        "2026-12-10T00:00:00.000Z",
      ]);
      assert.deepStrictEqual(yield* starts(lcpChart(90)), [
        "2026-09-20T00:00:00.000Z",
        "2026-12-10T00:00:00.000Z",
      ]);
      assert.deepStrictEqual(yield* starts(lcpChart(3, "hour")), [
        "2026-12-10T10:00:00.000Z",
        "2026-12-10T11:00:00.000Z",
      ]);
    }),
  );

  it.effect("starts days at midnight in the Site's time zone", () =>
    Effect.gen(function* () {
      // Amsterdam is UTC+1 in December.
      const site = newSite("Europe/Amsterdam");
      yield* seed(site.id, [
        { at: "2026-12-08T22:30:00Z", lcp: 1_000 }, // 23:30 on the 8th there
        { at: "2026-12-08T23:30:00Z", lcp: 1_000 }, // 00:30 on the 9th there
      ]);

      const points = yield* run(site, lcpChart(7));

      assert.deepStrictEqual(
        points.map(({ intervalStart, pageViews }) => ({
          intervalStart,
          pageViews,
        })),
        [
          { intervalStart: "2026-12-07T23:00:00.000Z", pageViews: 1 },
          { intervalStart: "2026-12-08T23:00:00.000Z", pageViews: 1 },
        ],
      );
    }),
  );

  it.effect("returns no points for a Period with no Page Views", () =>
    Effect.gen(function* () {
      const site = newSite();
      yield* seed(site.id, [{ at: "2026-11-01T08:00:00Z", lcp: 1_000 }]);

      assert.deepStrictEqual(yield* run(site, lcpChart(7)), []);
    }),
  );

  it.effect(
    "starts the Period at the start of an Interval, so it holds whole Intervals and today",
    () =>
      Effect.gen(function* () {
        const utc = newSite();
        // Amsterdam is UTC+1 in December, so its days start at 23:00 UTC.
        const amsterdam = newSite("Europe/Amsterdam");
        const seeded = [
          { at: "2026-12-03T22:30:00Z", lcp: 1_000 },
          { at: "2026-12-03T23:30:00Z", lcp: 1_000 },
          { at: "2026-12-04T00:30:00Z", lcp: 1_000 },
          { at: "2026-12-08T12:30:00Z", lcp: 1_000 },
          { at: "2026-12-08T13:15:00Z", lcp: 1_000 },
        ];
        yield* seed(utc.id, seeded);
        yield* seed(amsterdam.id, seeded);
        const starts = (
          site: ReturnType<typeof newSite>,
          chart: ChartDefinition,
        ) =>
          run(site, chart).pipe(
            Effect.map((points) => points.map((point) => point.intervalStart)),
          );

        // The last 7 days at noon on the 10th: the 4th to the 10th.
        assert.deepStrictEqual(yield* starts(utc, lcpChart(7)), [
          "2026-12-04T00:00:00.000Z",
          "2026-12-08T00:00:00.000Z",
        ]);
        assert.deepStrictEqual(yield* starts(amsterdam, lcpChart(7)), [
          "2026-12-03T23:00:00.000Z",
          "2026-12-07T23:00:00.000Z",
        ]);
        // The last 2 days at noon: 48 hours, the first starting at 13:00.
        assert.deepStrictEqual(yield* starts(utc, lcpChart(2)), [
          "2026-12-08T13:00:00.000Z",
        ]);
      }),
  );
});
