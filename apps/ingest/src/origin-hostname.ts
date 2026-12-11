import { Option } from "effect";

/**
 * The hostname in a request's `Origin` header, which browsers send with every
 * POST. Nothing for a missing header or an opaque `null` Origin.
 */
export const originHostname = (
  origin: string | undefined,
): Option.Option<string> =>
  Option.fromNullishOr(origin === undefined ? null : URL.parse(origin)).pipe(
    Option.map((url) => url.hostname),
    Option.filter((hostname) => hostname !== ""),
  );
