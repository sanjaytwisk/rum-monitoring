import { Command } from "effect/cli";
import { migrate } from "./migrate.ts";
import { site } from "./site.ts";
import { user } from "./user.ts";

export const rum = Command.make("rum").pipe(
  Command.withDescription("Operate a RUM Monitoring install"),
  Command.withSubcommands([migrate, site, user]),
);
