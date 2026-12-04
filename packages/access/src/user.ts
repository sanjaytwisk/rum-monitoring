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

/** A new password: long enough that a sign-in form is worth guarding. */
export const NewPassword = Schema.RedactedFromValue(
  Schema.String.pipe(
    Schema.check(
      Schema.isMinLength(8, { message: "Expected at least 8 characters" }),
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
