import { listSites, type Site } from "@rum/site";
import { Config, Context, Effect, Layer, Option, Ref } from "effect";

const byKey = (sites: ReadonlyArray<Site>): ReadonlyMap<string, Site> =>
  new Map(sites.map((site) => [site.key, site]));

/**
 * Every Site, by Site key, held in memory so that Postgres is never on the
 * Beacon hot path (ADR 0002). Loaded before ingest starts serving, then
 * reloaded every `INGEST_SITE_REFRESH` (30 seconds by default), so a new Site
 * is accepted without a restart. A failed reload keeps the Sites it had, and
 * leaves the cache stale until a reload succeeds.
 */
export class SiteCache extends Context.Service<
  SiteCache,
  {
    readonly find: (key: string) => Effect.Effect<Option.Option<Site>>;
    /** Whether the most recent load from Postgres succeeded. */
    readonly isFresh: Effect.Effect<boolean>;
  }
>()("@rum/ingest/SiteCache") {
  static readonly layer = Layer.effect(
    SiteCache,
    Effect.gen(function* () {
      const interval = yield* Config.Duration("INGEST_SITE_REFRESH").pipe(
        Config.withDefault("30 seconds"),
      );
      const sites = yield* Ref.make(byKey(yield* listSites));
      const fresh = yield* Ref.make(true);

      yield* listSites.pipe(
        Effect.flatMap((loaded) => Ref.set(sites, byKey(loaded))),
        Effect.andThen(Ref.set(fresh, true)),
        Effect.catchCause((cause) =>
          Effect.andThen(
            Ref.set(fresh, false),
            Effect.logError("Refreshing the Site cache failed", { cause }),
          ),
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
        isFresh: Ref.get(fresh),
      });
    }),
  );
}
