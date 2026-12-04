import { Schema } from "effect";

const label = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";

/**
 * A hostname a Site accepts Beacons from: either exact (`shop.com`) or a
 * wildcard for every subdomain at any depth (`*.shop.com`, which does not
 * match `shop.com` itself). Lowercase, without scheme, port or path.
 */
export const HostnamePattern = Schema.String.pipe(
  Schema.check(
    Schema.isMaxLength(253),
    Schema.isPattern(new RegExp(`^(?:\\*\\.)?${label}(?:\\.${label})*$`), {
      message:
        "a hostname pattern is a lowercase hostname such as shop.com, or *.shop.com for its subdomains",
    }),
  ),
);

/** Whether a hostname is allowed by any of a Site's hostname patterns. */
export const matchesHostname = (
  patterns: ReadonlyArray<string>,
  hostname: string,
): boolean => {
  const host = hostname.toLowerCase();
  return patterns.some((pattern) =>
    pattern.startsWith("*.")
      ? host.endsWith(pattern.slice(1))
      : host === pattern,
  );
};
