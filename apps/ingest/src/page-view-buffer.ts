import { ClickhouseClient } from "@effect/sql-clickhouse";
import {
  Config,
  Context,
  Data,
  Duration,
  Effect,
  Layer,
  Metric,
  Semaphore,
} from "effect";
import type { PageViewRow } from "./page-view-row.ts";

/** Beacons dropped because the buffer was at its cap. */
export const beaconsDropped = Metric.counter("ingest_beacons_dropped", {
  description: "Beacons dropped because the buffer was full",
  incremental: true,
});

/** Page View rows waiting to be written. */
export const bufferDepth = Metric.gauge("ingest_buffer_depth", {
  description: "Page View rows waiting to be written to ClickHouse",
});

/** How long each batch took to write to ClickHouse. */
export const flushLatency = Metric.timer("ingest_flush_latency", {
  description: "Time to write one batch of Page Views to ClickHouse",
});

/** The buffer is at its cap, so the row was dropped (and counted). */
export class BufferFull extends Data.TaggedError("BufferFull") {}

/**
 * Holds Page View rows in memory and writes them to ClickHouse in batches:
 * about once a second, or as soon as `INGEST_FLUSH_ROWS` rows are waiting,
 * whichever comes first (ADR 0003). It never holds more than
 * `INGEST_BUFFER_CAP` rows. A failed write keeps its rows for the next try,
 * so while ClickHouse is unavailable the buffer fills to the cap, and past it
 * rows are dropped and counted. On graceful shutdown, it writes what is
 * waiting.
 */
export class PageViewBuffer extends Context.Service<
  PageViewBuffer,
  { readonly add: (row: PageViewRow) => Effect.Effect<void, BufferFull> }
>()("@rum/ingest/PageViewBuffer") {
  static readonly layer = Layer.effect(
    PageViewBuffer,
    Effect.gen(function* () {
      const clickhouse = yield* ClickhouseClient.ClickhouseClient;
      const flushRows = yield* Config.Int("INGEST_FLUSH_ROWS").pipe(
        Config.withDefault(5_000),
      );
      const cap = yield* Config.Int("INGEST_BUFFER_CAP").pipe(
        Config.withDefault(100_000),
      );
      // Rows stay here until they are written, so the cap counts rows in
      // flight too. Changed only inside `Effect.sync`, so each change is atomic.
      const waiting: Array<PageViewRow> = [];
      // Whether the last write succeeded. While ClickHouse fails, only the
      // once-a-second flush retries, rather than every Beacon over a batch.
      let writing = true;
      const oneFlushAtATime = yield* Semaphore.make(1);
      const scope = yield* Effect.scope;

      const written = (count: number) =>
        Effect.sync(() => {
          waiting.splice(0, count);
          writing = true;
          return waiting.length;
        }).pipe(Effect.flatMap((depth) => Metric.update(bufferDepth, depth)));

      const write = (rows: ReadonlyArray<PageViewRow>) =>
        clickhouse.insertQuery({ table: "page_view", values: rows }).pipe(
          Effect.timed,
          Effect.flatMap(([took]) =>
            Effect.all([
              written(rows.length),
              Metric.update(flushLatency, took),
              Effect.logInfo("Wrote a batch of Page Views", {
                rows: rows.length,
                ms: Duration.toMillis(took),
              }),
            ]),
          ),
          Effect.catchCause((cause) =>
            Effect.andThen(
              Effect.sync(() => {
                writing = false;
              }),
              Effect.logError("Writing a batch of Page Views failed", {
                rows: rows.length,
                cause,
              }),
            ),
          ),
        );

      const flush = Effect.sync(() => waiting.slice()).pipe(
        Effect.flatMap((rows) =>
          rows.length === 0 ? Effect.void : write(rows),
        ),
      );

      // Every series shows on `/metrics` from the start, not from its first event.
      yield* Effect.all([
        Metric.value(beaconsDropped),
        Metric.value(flushLatency),
        Metric.update(bufferDepth, 0),
      ]);

      yield* flush.pipe(
        oneFlushAtATime.withPermits(1),
        Effect.delay("1 second"),
        Effect.forever,
        Effect.forkScoped,
      );
      // Graceful shutdown writes whatever is still waiting (ADR 0003).
      yield* Effect.addFinalizer(() => oneFlushAtATime.withPermits(1)(flush));

      const add = (row: PageViewRow) =>
        Effect.sync(() =>
          waiting.length >= cap ? undefined : waiting.push(row),
        ).pipe(
          Effect.flatMap((depth) =>
            depth === undefined
              ? Effect.andThen(
                  Metric.update(beaconsDropped, 1),
                  Effect.fail(new BufferFull()),
                )
              : Effect.andThen(
                  Metric.update(bufferDepth, depth),
                  depth >= flushRows && writing
                    ? Effect.forkIn(
                        oneFlushAtATime.withPermitsIfAvailable(1)(flush),
                        scope,
                      )
                    : Effect.void,
                ),
          ),
          Effect.asVoid,
        );

      return PageViewBuffer.of({ add });
    }),
  );
}
