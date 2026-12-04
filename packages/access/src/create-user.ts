import { Data, Effect, type Redacted, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { hashPassword } from "./password.ts";
import { User, type Role } from "./user.ts";

/** Another User already has this email address, ignoring case. */
export class EmailTaken extends Data.TaggedError("EmailTaken")<{
  readonly email: string;
}> {}

/** Creates a User who can sign in with this email address and password. */
export const createUser = Effect.fn("createUser")(function* (input: {
  readonly email: string;
  readonly password: Redacted.Redacted;
  readonly role: Role;
}) {
  const sql = yield* SqlClient.SqlClient;
  const passwordHash = yield* hashPassword(input.password);
  const rows = yield* sql`
    INSERT INTO "user" (email, password_hash, role)
    VALUES (${input.email}, ${passwordHash}, ${input.role})
    RETURNING id, email, role
  `.pipe(
    Effect.catchReason("SqlError", "UniqueViolation", () =>
      Effect.fail(new EmailTaken({ email: input.email })),
    ),
  );
  return yield* Schema.decodeUnknownEffect(User)(rows[0]).pipe(Effect.orDie);
});
