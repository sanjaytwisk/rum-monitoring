import { listSites } from "@rum/site";
import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { runtime } from "../runtime.ts";

/** Every Site, oldest first, as the Site list shows them. */
export const sitesFn = createServerFn({ method: "GET" }).handler(() =>
  listSites.pipe(
    Effect.map((sites) => sites.map(({ id, name }) => ({ id, name }))),
    runtime.runPromise,
  ),
);
