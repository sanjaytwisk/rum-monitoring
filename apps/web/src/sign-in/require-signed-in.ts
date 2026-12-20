import { NotSignedIn, signedInUser } from "@rum/access";
import { createServerOnlyFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { readSignInCookie } from "./sign-in-cookie.ts";

/**
 * The User this request's browser is signed in as, or NotSignedIn. Every
 * server function that returns dashboard data runs it first: a route's
 * redirect guards pages, not the server functions behind them. Server-only,
 * so the sign-in barrel keeps argon2 and cookies out of the browser.
 */
export const requireSignedIn = createServerOnlyFn(() =>
  Effect.fromOption(readSignInCookie(), () => new NotSignedIn()).pipe(
    Effect.flatMap(signedInUser),
  ),
);
