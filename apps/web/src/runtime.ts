import { ClickHouseLive } from "@rum/clickhouse";
import { PostgresLive } from "@rum/postgres";
import { Layer, ManagedRuntime } from "effect";

/**
 * The one runtime every server function runs its Effects on (ADR 0008). It is
 * built on first use and reads its config from the environment.
 *
 * Both layers provide the generic SqlClient and the last one wins: Postgres,
 * which the metadata packages use. ClickHouse is reached through its own
 * ClickhouseClient.
 */
export const runtime = ManagedRuntime.make(
  Layer.mergeAll(ClickHouseLive, PostgresLive),
);
