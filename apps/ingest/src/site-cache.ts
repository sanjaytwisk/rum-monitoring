import { listSites, type Site } from "@rum/site";
import { Config, Context, Effect, Layer, Option, Ref } from "effect";

const byKey = (sites: ReadonlyArray<Site>): ReadonlyMap<string, Site> =>
  new Map(sites.map((site) => [site.key, site]));

/**
 * Every Site, by Site key, held in memory so that Postgres is never on the
 * Beacon hot path (ADR 0002). Loaded before ingest starts serving, then
 * reloaded every `INGEST_SITE_REFRESH` (30 seconds by default), so a new Site
 * is accepted without a restart. A failed reload keeps the Sites it had.
 */
export class SiteCache extends Context.Service<
  SiteCache,
  { readonly find: (key: string) => Effect.Effect<Option.Option<Site>> }
>()("@rum/ingest/SiteCache") {
  static readonly layer = Layer.effect(
    SiteCache,
    Effect.gen(function* () {
      const interval = yield* Config.Duration("INGEST_SITE_REFRESH").pipe(
        Config.withDefault("30 seconds"),
      );
      const sites = yield* Ref.make(byKey(yield* listSites));

      yield* listSites.pipe(
        Effect.flatMap((fresh) => Ref.set(sites, byKey(fresh))),
        Effect.catchCause((cause) =>
          Effect.logError("Refreshing the Site cache failed", { cause }),
        ),
        Effect.delay(interval),
        Effect.forever,
        Effect.forkScoped,
      );

      return SiteCache.of({
        find: (key) =>
          Ref.get(sites).pipe(
            Effect.map((current) => Option.fromNullishOr(current.get(key))),
          ),
      });
    }),
  );
}
