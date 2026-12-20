---
status: accepted
---

# Privacy by default: no browser storage without consent, nothing identifying stored

The monitored Sites serve EU visitors. Under ePrivacy, reading or writing any id in the browser generally needs consent. So by default the Collector stores **nothing**: it runs in `session: "none"` mode, and Page Views have no Session. A Site that has obtained consent calls `consent(true)`, and the Collector then sets a first-party `_rum_s` cookie holding a random id with a 30-minute sliding expiry. `consent(false)` removes the cookie immediately. Page Views are never linked to a Session after the fact. Getting consent is the Site owner's job.

## Decisions

- **Consent is given per page.** The Collector keeps no record of consent, and it does not read `_rum_s` until the page calls `consent(true)`, so a Site calls it on every page, as consent managers do. `consent(true)` picks the page's Session and slides its 30-minute expiry, once per Page View, so a page left open past the expiry stays in the Session it joined. A Page View joins a Session only when consent comes before its first Beacon; withdrawing consent leaves the rest of that Page View's Beacons without one.
- **Sampling** keeps or drops whole Sessions when there is a Session, and single Page Views otherwise.
- **Ingest stores nothing identifying.** The IP address, the full User-Agent and the query string are discarded (ADR 0003). Each Site has an allowlist of query parameter names, empty by default. Email-looking strings in paths, Custom Data values and Server-Timing descriptions are replaced with `[email]`. The Collector has a `beforeSend` hook for any other scrubbing a Site needs. The docs say Custom Data must not hold personal data.
- **Allowed hostnames.** Each Site lists at least one hostname pattern (`*.shop.com` style), and Beacons without a matching `Origin` header are rejected and counted. This keeps out junk and copied snippets. It is not a security boundary.
- **Retention:** raw Page Views are kept for 13 months, so the same month last year is always available for a Comparison. The setting is organisation-wide and enforced by ClickHouse TTL (ADR 0005), with no rollups yet.
- **Disabling or deleting a Site.** Disable rejects the Site's Beacons and keeps its data until the TTL removes it. Delete removes the Site and all of its Page Views immediately, after the Admin types the Site's name to confirm.

## Considered options

- **A Session cookie by default**, as SpeedCurve does with `lux_uid`. This would need a consent banner on every EU Site.
- **A cookieless hash of the IP and User-Agent with a daily salt**, as Plausible does. That is still pseudonymous personal data under GDPR, it merges people behind the same NAT, and a stateless ingest service can't enforce the 30-minute inactivity cutoff with it.
