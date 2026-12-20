import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { runtime } from "../runtime.ts";
import { requireSignedIn } from "./require-signed-in.ts";

/** The User this browser is signed in as, or null. */
export const signedInUserFn = createServerFn({ method: "GET" }).handler(() =>
  requireSignedIn().pipe(
    Effect.catchTag("NotSignedIn", () => Effect.succeed(null)),
    runtime.runPromise,
  ),
);
