import { PostgresLive } from "@rum/postgres";
import { createSite } from "@rum/site";
import { Console, Effect, Option } from "effect";
import { Command, Flag } from "effect/cli";

const name = Flag.String("name").pipe(
  Flag.withDescription("What the dashboard calls the Site"),
);

const hostnamePatterns = Flag.String("hostname").pipe(
  Flag.atLeast(1),
  Flag.withDescription(
    "A hostname Beacons may come from, such as shop.com, or *.shop.com for its subdomains. Repeat for more.",
  ),
);

const timeZone = Flag.String("time-zone").pipe(
  Flag.optional,
  Flag.withDescription(
    "The IANA time zone the Site's days start in, such as Europe/Amsterdam (default: UTC)",
  ),
);

const createSiteAndPrintKey = Effect.fn("createSiteAndPrintKey")(
  function* (input: {
    readonly name: string;
    readonly hostnamePatterns: ReadonlyArray<string>;
    readonly timeZone: Option.Option<string>;
  }) {
    const site = yield* createSite({
      name: input.name,
      // Hostnames are case-insensitive; browsers send them in lowercase.
      hostnamePatterns: input.hostnamePatterns.map((pattern) =>
        pattern.toLowerCase(),
      ),
      ...Option.match(input.timeZone, {
        onNone: () => ({}),
        onSome: (zone) => ({ timeZone: zone }),
      }),
    }).pipe(Effect.provide(PostgresLive));
    // Only the key, so a script can capture it.
    yield* Console.log(site.key);
  },
);

export const siteCreate = Command.make(
  "create",
  { name, hostnamePatterns, timeZone },
  createSiteAndPrintKey,
).pipe(Command.withDescription("Create a Site and print its new Site key"));
