import { Effect } from "effect";
import { SqlClient } from "effect/sql";

// A person who can sign in to the dashboard (ADR 0007). Email addresses are
// unique ignoring case, so the unique index is on lower(email) and lookups
// compare lower() on both sides. `user` is a reserved word, hence the quotes.
export const user = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    CREATE TABLE "user" (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email         text NOT NULL,
      password_hash text NOT NULL,
      role          text NOT NULL CHECK (role IN ('admin', 'member')),
      created_at    timestamptz NOT NULL DEFAULT now()
    )
  `;
  yield* sql`CREATE UNIQUE INDEX user_email_key ON "user" (lower(email))`;
});
