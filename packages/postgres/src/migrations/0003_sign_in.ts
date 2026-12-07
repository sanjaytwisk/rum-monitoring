import { Effect } from "effect";
import { SqlClient } from "effect/sql";

// A User signed in to the dashboard (ADR 0007): never called a Session. Only a
// hash of the token is stored, so a leaked table can't be used to sign in.
// Signing out deletes the row, and starting a sign-in deletes expired ones.
export const signIn = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    CREATE TABLE sign_in (
      token_hash bytea PRIMARY KEY,
      user_id    uuid NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  yield* sql`CREATE INDEX sign_in_user_id ON sign_in (user_id)`;
  yield* sql`CREATE INDEX sign_in_expires_at ON sign_in (expires_at)`;
});
