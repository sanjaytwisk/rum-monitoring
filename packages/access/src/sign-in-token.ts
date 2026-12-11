import { Effect, Schema } from "effect";
import { createHash, randomBytes } from "node:crypto";

/**
 * The secret a browser holds while its User is signed in, sent in a cookie.
 * Only its hash is stored.
 */
export const SignInToken = Schema.NonEmptyString.pipe(
  Schema.brand("SignInToken"),
);
export type SignInToken = typeof SignInToken.Type;

/** A new random token: 256 bits, URL-safe. */
export const newSignInToken = Effect.sync(() =>
  SignInToken.make(randomBytes(32).toString("base64url")),
);

/** What the sign-in table stores instead of the token itself. */
export const hashSignInToken = (token: SignInToken): Buffer =>
  createHash("sha256").update(token).digest();
