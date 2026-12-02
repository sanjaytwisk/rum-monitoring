---
status: accepted
---

# A TanStack Start dashboard app over Effect packages

The dashboard is one full-stack app, `apps/web`, built with TanStack Start (React, TanStack Router, TanStack Query). Pages are rendered on the server for fast first loads, because a performance tool should be fast itself. Charts are the exception: they always draw in the browser. The logic behind the dashboard lives in Effect packages, so the backend has one style across ingest and the dashboard. This answers the open question in ADR 0003: yes, the rest of the backend uses Effect too.

## Decisions

- **Server functions are the dashboard's only API.** They are thin adapters. Each one validates its input with Effect Schema (through Standard Schema) and runs an Effect from a package on one shared `ManagedRuntime` built when the server starts. Query compilation lives in `packages/query`. Dashboards, Segments, Field Definitions and other metadata live in their own Effect packages.
- **Public HTTP endpoints, when they come** (for example read tokens for Budget checks in CI), are Start server routes that call the same packages. There is no second API service.
- **Chart data is streamed, never awaited.** Route loaders start Chart queries on the server without waiting for them. TanStack Query's server-rendering integration streams each result to the browser as it arrives. Each Chart holds a fixed-size skeleton until its data arrives, so the layout never shifts. The page HTML never waits for ClickHouse.
- **Postgres through `@effect/sql-pg`** with plain SQL mapped to Effect Schema models, and migrations run by the `@effect/sql` Migrator. No ORM, matching how ingest writes to ClickHouse.
- **Ingest stays a separate app** (ADR 0003). Public Beacon traffic never reaches the dashboard.

## Considered options

- **A Vite SPA plus an Effect `HttpApi` service.** It has a clean API boundary and a generated client, but no server rendering, and two apps to keep in step.
- **Server functions calling an internal `HttpApi`.** That adds a network hop and a second API surface for no benefit today.
- **Drizzle or Kysely.** They type-check queries, but sit outside Effect and bring their own migration tool.
