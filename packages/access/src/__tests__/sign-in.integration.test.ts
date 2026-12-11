import { NodeServices } from "@effect/platform-node";
import { assert, layer } from "@effect/vitest";
import { PostgresLive, migrate } from "@rum/postgres";
import { postgresEnv, startPostgres } from "@rum/test-databases";
import { ConfigProvider, Effect, Layer, Redacted } from "effect";
import { SqlClient } from "effect/sql";
import { TestClock } from "effect/testing";
import {
  EmailTaken,
  NotSignedIn,
  WrongCredentials,
  createUser,
  resetPassword,
  signIn,
  signOut,
  signedInUser,
  SignInToken,
} from "../index.ts";

/** A migrated, throwaway Postgres for this file. */
const TestPostgres = Layer.unwrap(
  Effect.acquireRelease(Effect.promise(startPostgres), (postgres) =>
    Effect.promise(() => postgres.stop()),
  ).pipe(
    Effect.map((postgres) =>
      PostgresLive.pipe(
        Layer.tap((services) =>
          migrate.pipe(
            Effect.provide(services),
            Effect.provide(NodeServices.layer),
          ),
        ),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: postgresEnv(postgres) }),
          ),
        ),
      ),
    ),
  ),
);

const password = Redacted.make("correct horse battery");

layer(TestPostgres, { excludeTestServices: true, timeout: "2 minutes" })(
  "sign-in",
  (it) => {
    it.effect("signing in with the right password starts a sign-in", () =>
      Effect.gen(function* () {
        const created = yield* createUser({
          email: "ada@example.com",
          password,
          role: "admin",
        });

        const { token } = yield* signIn({ email: "ada@example.com", password });

        assert.deepStrictEqual(yield* signedInUser(token), created);
      }),
    );

    it.effect("compares email addresses ignoring case", () =>
      Effect.gen(function* () {
        const created = yield* createUser({
          email: "Grace@Example.com",
          password,
          role: "member",
        });

        const { token } = yield* signIn({
          email: "grace@EXAMPLE.com",
          password,
        });
        assert.deepStrictEqual(yield* signedInUser(token), created);

        assert.instanceOf(
          yield* Effect.flip(
            createUser({ email: "GRACE@example.com", password, role: "admin" }),
          ),
          EmailTaken,
        );
      }),
    );

    it.effect("a wrong password and an unknown email fail the same way", () =>
      Effect.gen(function* () {
        yield* createUser({
          email: "alan@example.com",
          password,
          role: "admin",
        });

        const wrongPassword = yield* Effect.flip(
          signIn({
            email: "alan@example.com",
            password: Redacted.make("wrong password"),
          }),
        );
        const unknownEmail = yield* Effect.flip(
          signIn({ email: "nobody@example.com", password }),
        );

        assert.instanceOf(wrongPassword, WrongCredentials);
        assert.deepStrictEqual(unknownEmail, wrongPassword);
      }),
    );

    it.effect("a sign-in expires after two weeks", () =>
      Effect.gen(function* () {
        yield* createUser({
          email: "linus@example.com",
          password,
          role: "admin",
        });
        const { token } = yield* signIn({
          email: "linus@example.com",
          password,
        });

        yield* TestClock.adjust("13 days");
        assert.strictEqual(
          (yield* signedInUser(token)).email,
          "linus@example.com",
        );

        yield* TestClock.adjust("1 day");
        assert.instanceOf(yield* Effect.flip(signedInUser(token)), NotSignedIn);
      }).pipe(Effect.provide(TestClock.layer())),
    );

    it.effect("starting a sign-in deletes the ones that expired", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;
        const user = yield* createUser({
          email: "margaret@example.com",
          password,
          role: "admin",
        });
        yield* signIn({ email: "margaret@example.com", password });

        yield* TestClock.adjust("15 days");
        yield* signIn({ email: "margaret@example.com", password });

        const rows = yield* sql`
          SELECT 1 FROM sign_in WHERE user_id = ${user.id}
        `;
        assert.strictEqual(rows.length, 1);
      }).pipe(Effect.provide(TestClock.layer())),
    );

    it.effect("signing out ends the sign-in", () =>
      Effect.gen(function* () {
        yield* createUser({
          email: "barbara@example.com",
          password,
          role: "admin",
        });
        const { token } = yield* signIn({
          email: "barbara@example.com",
          password,
        });

        yield* signOut(token);

        assert.instanceOf(yield* Effect.flip(signedInUser(token)), NotSignedIn);
      }),
    );

    it.effect("resetting the password ends every sign-in", () =>
      Effect.gen(function* () {
        yield* createUser({
          email: "edsger@example.com",
          password,
          role: "admin",
        });
        const { token } = yield* signIn({
          email: "edsger@example.com",
          password,
        });

        yield* resetPassword({
          email: "Edsger@example.com",
          password: Redacted.make("a brand new password"),
        });

        assert.instanceOf(yield* Effect.flip(signedInUser(token)), NotSignedIn);
      }),
    );

    it.effect("an unknown token is not signed in", () =>
      Effect.gen(function* () {
        // A token the server never issued, as a browser might send.
        const forged = SignInToken.make("not-a-real-token");
        assert.instanceOf(
          yield* Effect.flip(signedInUser(forged)),
          NotSignedIn,
        );
      }),
    );
  },
);
