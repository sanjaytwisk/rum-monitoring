import { Data, Effect, type Redacted } from "effect";
import { SqlClient } from "effect/sql";
import { hashPassword } from "./password.ts";

/** No User has this email address, ignoring case. */
export class UnknownUser extends Data.TaggedError("UnknownUser")<{
  readonly email: string;
}> {}

/**
 * Gives a User a new password. The old one stops working, and every sign-in
 * the User has ends, so whoever knew the old password is signed out too.
 */
export const resetPassword = Effect.fn("resetPassword")(function* (input: {
  readonly email: string;
  readonly password: Redacted.Redacted;
}) {
  const sql = yield* SqlClient.SqlClient;
  const passwordHash = yield* hashPassword(input.password);
  // One statement, so the new password and the ended sign-ins land together.
  const updated = yield* sql`
    WITH updated AS (
      UPDATE "user" SET password_hash = ${passwordHash}
      WHERE lower(email) = lower(${input.email})
      RETURNING id
    ), ended AS (
      DELETE FROM sign_in WHERE user_id IN (SELECT id FROM updated)
    )
    SELECT id FROM updated
  `;
  if (updated.length === 0) {
    yield* new UnknownUser({ email: input.email });
  }
});
