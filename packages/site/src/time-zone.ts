import { Schema } from "effect";

/** Whether the runtime knows this IANA time zone under exactly this name. */
const isKnownTimeZone = (name: string): boolean => {
  try {
    return (
      new Intl.DateTimeFormat("en", { timeZone: name }).resolvedOptions()
        .timeZone === name
    );
  } catch {
    return false;
  }
};

/**
 * An IANA time zone name such as `Europe/Amsterdam`, spelled as the runtime
 * spells it, so ClickHouse and Postgres read the same zone.
 */
export const TimeZone = Schema.String.pipe(
  Schema.check(
    Schema.makeFilter((name: string) =>
      isKnownTimeZone(name)
        ? undefined
        : `"${name}" is not a known IANA time zone, such as Europe/Amsterdam`,
    ),
  ),
);
