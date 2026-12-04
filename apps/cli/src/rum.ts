import { Command } from "effect/cli";
import { migrate } from "./migrate.ts";

export const rum = Command.make("rum").pipe(
  Command.withDescription("Operate a RUM Monitoring install"),
  Command.withSubcommands([migrate]),
);
