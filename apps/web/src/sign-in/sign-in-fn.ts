import { signIn } from "@rum/access";
import { createServerFn } from "@tanstack/react-start";
import { Effect, Schema } from "effect";
import { runtime } from "../runtime.ts";
import { setSignInCookie } from "./sign-in-cookie.ts";

const SignInInput = Schema.Struct({
  email: Schema.String,
  password: Schema.RedactedFromValue(Schema.String),
});

/**
 * Starts a sign-in and sets its cookie. A wrong password and an unknown
 * email give the same answer.
 */
export const signInFn = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(SignInInput))
  .handler(({ data }) =>
    signIn(data).pipe(
      Effect.tap(({ token, expiresAt }) =>
        Effect.sync(() => setSignInCookie(token, expiresAt)),
      ),
      Effect.as({ signedIn: true } as const),
      Effect.catchTag("WrongCredentials", () =>
        Effect.succeed({ signedIn: false } as const),
      ),
      runtime.runPromise,
    ),
  );
