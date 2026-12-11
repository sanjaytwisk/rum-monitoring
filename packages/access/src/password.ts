import { hash, verify } from "@node-rs/argon2";
import { Effect, Redacted } from "effect";

// @node-rs/argon2 defaults to argon2id with m = 19 MiB, t = 2, p = 1: the
// OWASP minimum. The PHC string it returns carries the salt and parameters,
// so they can be raised later without a migration.

/** Hashes a password with argon2id. */
export const hashPassword = (password: Redacted.Redacted) =>
  Effect.promise(() => hash(Redacted.value(password)));

/** Whether a password matches a hash from `hashPassword`. */
export const verifyPassword = (
  passwordHash: string,
  password: Redacted.Redacted,
) => Effect.promise(() => verify(passwordHash, Redacted.value(password)));

/**
 * The hash of a random password nobody knows, with the default parameters. It
 * is checked when the email is unknown, so that an unknown email takes as long
 * as a wrong password and the timing doesn't reveal who has an account.
 */
export const unknownUserHash =
  "$argon2id$v=19$m=19456,t=2,p=1$4Ju7J0ChOqPoQnp1fiOrww$F3evbtsKF7yV8VEN5taMd2MoiJBPW4bIl29xzVoxREQ";
