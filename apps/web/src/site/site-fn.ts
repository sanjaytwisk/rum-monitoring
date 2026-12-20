import { type Site, SiteId, findSite } from "@rum/site";
import { createServerFn } from "@tanstack/react-start";
import { Effect, Option, Schema } from "effect";
import { runtime } from "../runtime.ts";
import { requireSignedIn } from "../sign-in/index.ts";

// Any string: a page URL that names no Site is a not-found, not an error.
const SiteInput = Schema.Struct({ siteId: Schema.String });

const decodeSiteId = Schema.decodeUnknownOption(SiteId);

/** The Site a Site page shows, or null when there is none with this id. */
export const siteFn = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(SiteInput))
  .handler(({ data }) =>
    requireSignedIn().pipe(
      Effect.andThen(
        Option.match(decodeSiteId(data.siteId), {
          onNone: () => Effect.succeed(Option.none<Site>()),
          onSome: findSite,
        }),
      ),
      Effect.map(
        Option.match({
          onNone: () => null,
          onSome: ({ id, name }) => ({ id, name }),
        }),
      ),
      runtime.runPromise,
    ),
  );
