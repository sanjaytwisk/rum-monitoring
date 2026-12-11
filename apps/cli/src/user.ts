import { Email, NewPassword, createUser, resetPassword } from "@rum/access";
import { PostgresLive } from "@rum/postgres";
import { Console, Effect, Redacted } from "effect";
import { Command, Flag, Prompt } from "effect/cli";

const email = Flag.String("email").pipe(
  Flag.withDescription("The User's email address"),
  Flag.withSchema(Email),
);

// Asked for without echo when not given, so it stays out of shell history.
const password = Flag.String("password").pipe(
  Flag.withDescription("The new password; asked for when left out"),
  Flag.withFallbackPrompt(
    Prompt.Hidden({ message: "Password" }).pipe(Prompt.map(Redacted.value)),
  ),
  Flag.withSchema(NewPassword),
);

const admin = Flag.Boolean("admin").pipe(
  Flag.withDescription("Make the User an Admin instead of a Member"),
  Flag.withDefault(false),
);

const roleNames = { admin: "Admin", member: "Member" } as const;

const createAndReport = Effect.fn("createAndReport")(function* (input: {
  readonly email: string;
  readonly password: Redacted.Redacted;
  readonly admin: boolean;
}) {
  const user = yield* createUser({
    ...input,
    role: input.admin ? "admin" : "member",
  }).pipe(Effect.provide(PostgresLive));
  yield* Console.log(`Created ${roleNames[user.role]} ${user.email}.`);
});

const resetPasswordAndReport = Effect.fn("resetPasswordAndReport")(
  function* (input: {
    readonly email: string;
    readonly password: Redacted.Redacted;
  }) {
    yield* resetPassword(input).pipe(Effect.provide(PostgresLive));
    yield* Console.log(`Reset the password of ${input.email}.`);
  },
);

const create = Command.make(
  "create",
  { email, password, admin },
  createAndReport,
).pipe(Command.withDescription("Create a User who can sign in"));

const resetPasswordCommand = Command.make(
  "reset-password",
  { email, password },
  resetPasswordAndReport,
).pipe(
  Command.withDescription(
    "Set a new password for a User and sign them out everywhere",
  ),
);

export const user = Command.make("user").pipe(
  Command.withDescription("Manage the Users who can sign in to the dashboard"),
  Command.withSubcommands([create, resetPasswordCommand]),
);
