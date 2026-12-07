import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import {
  EmailTaken,
  WrongCredentials,
  signIn,
  signedInUser,
} from "@rum/access";
import { PostgresLive, migrate } from "@rum/postgres";
import { postgresEnv, startPostgres } from "@rum/test-databases";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { ConfigProvider, Effect, Layer, Redacted } from "effect";
import { Command } from "effect/cli";
import { TestConsole } from "effect/testing";
import { beforeAll } from "vitest";
import { rum } from "../rum.ts";

let postgres: StartedPostgreSqlContainer;

beforeAll(async () => {
  postgres = await startPostgres();
  await Effect.runPromise(
    migrate.pipe(Effect.provide([database(), NodeServices.layer])),
  );
  return async () => {
    await postgres.stop();
  };
});

const env = () =>
  ConfigProvider.layer(ConfigProvider.fromEnv({ env: postgresEnv(postgres) }));

const database = () => PostgresLive.pipe(Layer.provide(env()));

/** Runs `rum` with these arguments and returns the lines it printed. */
const run = (...args: ReadonlyArray<string>) =>
  Command.runWith(rum, { version: "test" })(args).pipe(
    Effect.andThen(TestConsole.logLines),
    Effect.provide(
      Layer.mergeAll(NodeServices.layer, Layer.fresh(TestConsole.layer), env()),
    ),
  );

/** Signs in through the access package, as the dashboard does. */
const signInAs = (email: string, password: string) =>
  signIn({ email, password: Redacted.make(password) }).pipe(
    Effect.flatMap(({ token }) => signedInUser(token)),
    Effect.provide(database()),
  );

// The cases share one migrated Postgres and use their own email addresses.
describe("rum user", () => {
  it.effect("create --admin creates an Admin who can sign in", () =>
    Effect.gen(function* () {
      const lines = yield* run(
        "user",
        "create",
        "--admin",
        "--email",
        "ada@example.com",
        "--password",
        "correct horse battery",
      );

      assert.deepStrictEqual(lines, ["Created Admin ada@example.com."]);
      const user = yield* signInAs("ada@example.com", "correct horse battery");
      assert.strictEqual(user.role, "admin");
      assert.strictEqual(user.email, "ada@example.com");
    }),
  );

  it.effect("create refuses an email address that is taken, in any case", () =>
    Effect.gen(function* () {
      yield* run(
        "user",
        "create",
        "--admin",
        "--email",
        "grace@example.com",
        "--password",
        "correct horse battery",
      );

      const error = yield* Effect.flip(
        run(
          "user",
          "create",
          "--email",
          "GRACE@example.com",
          "--password",
          "another password",
        ),
      );

      assert.instanceOf(error, EmailTaken);
    }),
  );

  it.effect("reset-password makes the old password stop working", () =>
    Effect.gen(function* () {
      yield* run(
        "user",
        "create",
        "--admin",
        "--email",
        "alan@example.com",
        "--password",
        "the old passphrase",
      );

      const lines = yield* run(
        "user",
        "reset-password",
        "--email",
        "Alan@example.com",
        "--password",
        "the new passphrase",
      );

      assert.deepStrictEqual(lines, [
        "Reset the password of Alan@example.com.",
      ]);
      const old = yield* Effect.flip(
        signInAs("alan@example.com", "the old passphrase"),
      );
      assert.instanceOf(old, WrongCredentials);
      const user = yield* signInAs("alan@example.com", "the new passphrase");
      assert.strictEqual(user.email, "alan@example.com");
    }),
  );
});
