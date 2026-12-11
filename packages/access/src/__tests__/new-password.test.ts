import { assert, describe, it } from "@effect/vitest";
import { Exit, Schema } from "effect";
import { NewPassword } from "../index.ts";

const accepts = (length: number) =>
  Exit.isSuccess(Schema.decodeUnknownExit(NewPassword)("a".repeat(length)));

// NIST SP 800-63B for password-only sign-in: at least 15 characters, and a
// maximum high enough for passphrases but low enough that hashing stays cheap.
describe("NewPassword", () => {
  it("refuses fewer than 15 characters", () => {
    assert.isFalse(accepts(14));
  });

  it("accepts 15 to 128 characters", () => {
    assert.isTrue(accepts(15));
    assert.isTrue(accepts(128));
  });

  it("refuses more than 128 characters", () => {
    assert.isFalse(accepts(129));
  });

  it("needs no particular kinds of character", () => {
    assert.isTrue(
      Exit.isSuccess(
        Schema.decodeUnknownExit(NewPassword)("correct horse battery"),
      ),
    );
  });
});
