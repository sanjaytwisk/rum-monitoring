import { truncate } from "./truncate.ts";

// A path long enough for any real page.
const maxPath = 2_048;

/**
 * An email address, also with its `@` percent-encoded as `%40`. It stays
 * within one path segment, since `/` is not part of it. Every part has a
 * length cap, as in RFC 5321, so that a long path matches in linear time.
 */
const emailAddress =
  /[a-z0-9._%+-]{1,64}(?:@|%40)[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){0,8}\.[a-z]{2,24}/gi;

/**
 * The path as stored (ADR 0003, ADR 0006):
 * - without anything from a `?` or `#` on: the Collector strips the query
 *   string, and ingest discards one that gets through (until the per-Site
 *   query parameter allowlist of ADR 0006 arrives, nothing is kept);
 * - with `[email]` in place of every email address;
 * - trimmed to `maxPath`, after redacting, so that trimming can't cut an
 *   address short of what the pattern recognises.
 */
export const pagePath = (path: string): string =>
  truncate(
    path.replace(/[?#].*$/s, "").replace(emailAddress, "[email]"),
    maxPath,
  );
