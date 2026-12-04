import { ClickhouseClient } from "@effect/sql-clickhouse";
import { Config, Context, Effect, Layer, Queue } from "effect";
import type { PageViewRow } from "./page-view-row.ts";

/**
 * Holds Page View rows in memory and writes them to ClickHouse in batches:
 * about once a second, or as soon as `INGEST_FLUSH_ROWS` rows are waiting,
 * whichever comes first (ADR 0003).
 */
export class PageViewBuffer extends Context.Service<
  PageViewBuffer,
  { readonly add: (row: PageViewRow) => Effect.Effect<void> }
>()("@rum/ingest/PageViewBuffer") {
  static readonly layer = Layer.effect(
    PageViewBuffer,
    Effect.gen(function* () {
      const clickhouse = yield* ClickhouseClient.ClickhouseClient;
      const flushRows = yield* Config.Int("INGEST_FLUSH_ROWS").pipe(
        Config.withDefault(5_000),
      );
      const queue = yield* Queue.unbounded<PageViewRow>();
      const scope = yield* Effect.scope;

      const flush = Queue.clear(queue).pipe(
        Effect.flatMap((rows) =>
          rows.length === 0
            ? Effect.void
            : clickhouse.insertQuery({ table: "page_view", values: rows }).pipe(
                Effect.catchCause((cause) =>
                  Effect.logError("Writing a batch of Page Views failed", {
                    rows: rows.length,
                    cause,
                  }),
                ),
              ),
        ),
      );

      yield* flush.pipe(
        Effect.delay("1 second"),
        Effect.forever,
        Effect.forkScoped,
      );

      const add = (row: PageViewRow) =>
        Queue.offer(queue, row).pipe(
          Effect.andThen(Queue.size(queue)),
          Effect.flatMap((size) =>
            size >= flushRows ? Effect.forkIn(flush, scope) : Effect.void,
          ),
          Effect.asVoid,
        );

      return PageViewBuffer.of({ add });
    }),
  );
}
