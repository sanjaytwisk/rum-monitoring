import { signedInUser } from "@rum/access";
import { createServerFn } from "@tanstack/react-start";
import { Effect, Option } from "effect";
import { runtime } from "../runtime.ts";
import { readSignInCookie } from "./sign-in-cookie.ts";

/** The User this browser is signed in as, or null. */
export const signedInUserFn = createServerFn({ method: "GET" }).handler(() =>
  Option.match(readSignInCookie(), {
    onNone: () => Effect.succeed(null),
    onSome: (token) =>
      signedInUser(token).pipe(
        Effect.catchTag("NotSignedIn", () => Effect.succeed(null)),
      ),
  }).pipe(runtime.runPromise),
);
