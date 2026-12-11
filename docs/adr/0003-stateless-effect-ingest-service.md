---
status: accepted
---

# A stateless ingest service in Effect, batching in process, with no queue

Ingest is its own app (`apps/ingest`), separate from the query API, so hostile public traffic never reaches the authenticated API, and the two scale and deploy separately. It is written with Effect (`@effect/platform-node` for HTTP, `@effect/sql-clickhouse` for writes). Whether the rest of the backend also uses Effect is decided by the query API decision, not here. The service holds no Page View state. It validates, enriches and buffers Beacons, and writes them to ClickHouse in batches about once a second or every N rows, whichever comes first, flushing the buffer on graceful shutdown.

## Decisions

- **No queue.** At about 40 Beacons/s, and with 7–8% of Beacons already lost in the browser, a durable queue (Redis Streams, NATS, Kafka) adds a service for little gain. We accept losing the in-memory buffer on a crash. When ClickHouse is unavailable the buffer is bounded: past the cap, Beacons are dropped and counted. We would reconsider if we ever need to replay data.
- **Batch in the client rather than with ClickHouse async inserts.** This is ClickHouse's recommendation for a single writer service, and it keeps backpressure in our hands.
- **One Beacon schema.** `packages/beacon` defines it in Effect Schema. Ingest validates with it, and the Collector uses `import type` only, so it adds nothing to the bundle. An unknown Site key, an invalid body, or a body over 64 KiB gets a 4xx response and is counted. Oversized maps and strings are trimmed rather than rejected. A valid Beacon gets `204` immediately.
- **Enrichment at ingest, nothing identifying stored.** Browser, OS and device type come from the User-Agent, and country from the IP via a local GeoIP database. Known bots are dropped. The IP address, the full User-Agent string and the URL query string are discarded once enrichment is done. Hostname and path are kept.
  - The GeoIP database is a MaxMind DB file that ingest loads at start-up, DB-IP's IP to Country Lite by default: it needs no account, and its CC BY 4.0 licence asks only that the install credit DB-IP. Any GeoIP2-compatible country file can replace it.
  - The visitor's IP comes from `X-Forwarded-For` only when the connection is from loopback or a private network, where Caddy sits (ADR 0011). Otherwise the connection's own address is used.
  - A known bot, or a client with no User-Agent, gets the same `204` as a browser, so it learns nothing, and is counted as rejected with the reason `bot`.
