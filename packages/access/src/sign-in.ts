import { Data, DateTime, Effect, type Redacted, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { unknownUserHash, verifyPassword } from "./password.ts";
import {
  hashSignInToken,
  newSignInToken,
  type SignInToken,
} from "./sign-in-token.ts";
import { User, UserId } from "./user.ts";

// Signing in to the dashboard is a sign-in, never a Session (ADR 0007). A
// sign-in lasts two weeks from when it starts; signing out ends it at once.

/**
 * The email address is unknown or the password is wrong. The two are one
 * error, so the sign-in form doesn't reveal who has an account.
 */
export class WrongCredentials extends Data.TaggedError(
  "WrongCredentials",
)<{}> {}

/** The token belongs to no sign-in, or to one that expired or ended. */
export class NotSignedIn extends Data.TaggedError("NotSignedIn")<{}> {}

const signInLength = { weeks: 2 } as const;

const Credentials = Schema.Array(
  Schema.Struct({ id: UserId, passwordHash: Schema.String }),
);

const Users = Schema.Array(User);

/** Starts a sign-in for the User with this email address and password. */
export const signIn = Effect.fn("signIn")(function* (input: {
  readonly email: string;
  readonly password: Redacted.Redacted;
}) {
  const sql = yield* SqlClient.SqlClient;
  const [user] = yield* sql`
    SELECT id, password_hash FROM "user" WHERE lower(email) = lower(${input.email})
  `.pipe(
    Effect.flatMap((rows) =>
      Schema.decodeUnknownEffect(Credentials)(rows).pipe(Effect.orDie),
    ),
  );
  // Verify even when the email is unknown, so both failures take as long.
  const matches = yield* verifyPassword(
    user?.passwordHash ?? unknownUserHash,
    input.password,
  );
  if (user === undefined || !matches) {
    return yield* new WrongCredentials();
  }

  const token = yield* newSignInToken;
  const now = yield* DateTime.now;
  const expiresAt = DateTime.add(now, signInLength);
  // Expired sign-ins are deleted here rather than by a background job: every
  // sign-in that starts tidies up after the ones that ran out.
  yield* sql`
    WITH expired AS (
      DELETE FROM sign_in WHERE expires_at <= ${DateTime.toDate(now)}
    )
    INSERT INTO sign_in (token_hash, user_id, expires_at)
    VALUES (${hashSignInToken(token)}, ${user.id}, ${DateTime.toDate(expiresAt)})
  `;
  return { token, expiresAt };
});

/** The User a sign-in token belongs to, while that sign-in lasts. */
export const signedInUser = Effect.fn("signedInUser")(function* (
  token: SignInToken,
) {
  const sql = yield* SqlClient.SqlClient;
  const now = yield* DateTime.now;
  const [user] = yield* sql`
    SELECT u.id, u.email, u.role
    FROM sign_in s JOIN "user" u ON u.id = s.user_id
    WHERE s.token_hash = ${hashSignInToken(token)}
      AND s.expires_at > ${DateTime.toDate(now)}
  `.pipe(
    Effect.flatMap((rows) =>
      Schema.decodeUnknownEffect(Users)(rows).pipe(Effect.orDie),
    ),
  );
  if (user === undefined) {
    return yield* new NotSignedIn();
  }
  return user;
});

/** Ends a sign-in. Ending one that already ended does nothing. */
export const signOut = Effect.fn("signOut")(function* (token: SignInToken) {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`DELETE FROM sign_in WHERE token_hash = ${hashSignInToken(token)}`;
});
