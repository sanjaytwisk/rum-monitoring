import { Schema } from "effect";

export const UserId = Schema.String.pipe(
  Schema.check(Schema.isUUID()),
  Schema.brand("UserId"),
);
export type UserId = typeof UserId.Type;

/** What a User may change (ADR 0007). */
export const Role = Schema.Literals(["admin", "member"]);
export type Role = typeof Role.Type;

/** An email address, compared ignoring case wherever it is looked up. */
export const Email = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(/^[^\s@]+@[^\s@]+$/, {
      message: "Expected an email address",
    }),
  ),
);

// NIST SP 800-63B for password-only sign-in: no rules about kinds of
// character, at least 15 characters, and a cap so a huge password can't tie up
// argon2 hashing while still leaving room for passphrases.
const minPasswordLength = 15;
const maxPasswordLength = 128;

/** A new password, as NIST SP 800-63B asks of password-only sign-in. */
export const NewPassword = Schema.RedactedFromValue(
  Schema.String.pipe(
    Schema.check(
      Schema.isMinLength(minPasswordLength, {
        message: `Expected at least ${minPasswordLength} characters`,
      }),
      Schema.isMaxLength(maxPasswordLength, {
        message: `Expected at most ${maxPasswordLength} characters`,
      }),
    ),
  ),
);

/** A person who can sign in to the dashboard. */
export const User = Schema.Struct({
  id: UserId,
  email: Schema.String,
  role: Role,
});
export type User = typeof User.Type;
