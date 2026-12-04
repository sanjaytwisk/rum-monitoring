import { signOut } from "@rum/access";
import { createServerFn } from "@tanstack/react-start";
import { Effect, Option } from "effect";
import { runtime } from "../runtime.ts";
import { clearSignInCookie, readSignInCookie } from "./sign-in-cookie.ts";

/** Ends this browser's sign-in and clears its cookie. */
export const signOutFn = createServerFn({ method: "POST" }).handler(() =>
  Option.match(readSignInCookie(), {
    onNone: () => Effect.void,
    onSome: signOut,
  }).pipe(
    Effect.tap(() => Effect.sync(clearSignInCookie)),
    Effect.as(null),
    runtime.runPromise,
  ),
);
