import { listSites } from "@rum/site";
import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { runtime } from "../runtime.ts";
import { requireSignedIn } from "../sign-in/index.ts";

/** Every Site, oldest first, as the Site list shows them. */
export const sitesFn = createServerFn({ method: "GET" }).handler(() =>
  requireSignedIn().pipe(
    Effect.andThen(listSites),
    Effect.map((sites) => sites.map(({ id, name }) => ({ id, name }))),
    runtime.runPromise,
  ),
);
