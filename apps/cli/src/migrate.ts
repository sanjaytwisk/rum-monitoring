import { ClickhouseLive, migrate as migrateClickhouse } from "@rum/clickhouse";
import { Console, Effect } from "effect";
import { Command } from "effect/cli";

export const migrate = Command.make(
  "migrate",
  {},
  Effect.fn(function* () {
    const applied = yield* migrateClickhouse.pipe(
      Effect.provide(ClickhouseLive),
    );
    if (applied.length === 0) {
      yield* Console.log("ClickHouse is up to date.");
    }
    for (const [id, name] of applied) {
      yield* Console.log(`ClickHouse: applied ${id}_${name}`);
    }
  }),
).pipe(Command.withDescription("Apply pending database migrations"));
