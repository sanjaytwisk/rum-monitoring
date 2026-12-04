import { ClickHouseLive, migrate as migrateClickHouse } from "@rum/clickhouse";
import { PostgresLive, migrate as migratePostgres } from "@rum/postgres";
import { Console, Effect } from "effect";
import { Command } from "effect/cli";

/** Prints what one database's migrator did. */
const reportApplied = Effect.fn(function* (
  database: string,
  applied: ReadonlyArray<readonly [id: number, name: string]>,
) {
  if (applied.length === 0) {
    yield* Console.log(`${database} is up to date.`);
  }
  for (const [id, name] of applied) {
    yield* Console.log(
      `${database}: applied ${String(id).padStart(4, "0")}_${name}`,
    );
  }
});

export const migrate = Command.make(
  "migrate",
  {},
  Effect.fn(function* () {
    yield* reportApplied(
      "ClickHouse",
      yield* migrateClickHouse.pipe(Effect.provide(ClickHouseLive)),
    );
    yield* reportApplied(
      "Postgres",
      yield* migratePostgres.pipe(Effect.provide(PostgresLive)),
    );
  }),
).pipe(Command.withDescription("Apply pending database migrations"));
