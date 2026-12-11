/**
 * An email address, also with its `@` percent-encoded as `%40`. It stays
 * within one path segment, since `/` is not part of it.
 */
const emailAddress =
  /[a-z0-9._%+-]+(?:@|%40)[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;

/** The text with `[email]` in place of every email address (ADR 0006). */
export const redactEmails = (text: string): string =>
  text.replace(emailAddress, "[email]");
