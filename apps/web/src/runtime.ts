import { PostgresLive } from "@rum/postgres";
import { ManagedRuntime } from "effect";

/**
 * The one runtime every server function runs its Effects on (ADR 0008). It is
 * built on first use and reads its config from the environment.
 */
export const runtime = ManagedRuntime.make(PostgresLive);
