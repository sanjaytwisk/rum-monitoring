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
  yield* sql.withTransaction(
    Effect.gen(function* () {
      const updated = yield* sql`
          UPDATE "user" SET password_hash = ${passwordHash}
          WHERE lower(email) = lower(${input.email})
          RETURNING id
        `;
      if (updated.length === 0) {
        return yield* new UnknownUser({ email: input.email });
      }
      return yield* sql`
          DELETE FROM sign_in
          WHERE user_id = (SELECT id FROM "user" WHERE lower(email) = lower(${input.email}))
        `.pipe(Effect.asVoid);
    }),
  );
});
