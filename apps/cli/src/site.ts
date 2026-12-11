import { Command } from "effect/cli";
import { siteCreate } from "./site-create.ts";

export const site = Command.make("site").pipe(
  Command.withDescription("Manage the Sites being monitored"),
  Command.withSubcommands([siteCreate]),
);
