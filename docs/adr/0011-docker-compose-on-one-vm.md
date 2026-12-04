---
status: accepted
---

# Docker Compose on one VM behind Caddy

The supported install is one `compose.yaml` plus an `.env` file on a single Linux VM: `caddy`, `ingest`, `web`, `clickhouse`, `postgres`, a one-shot `migrate` service and a scheduled backup service. This fits the single-node target of about 50M Page Views a month (ADR 0002) at the lowest cost in money and effort. Our own instance runs on a budget EU VM (for example Hetzner Cloud), which also suits the EU Sites (ADR 0006). It is sized for its own traffic, not for that target.

## Decisions

- **Our own instance starts at 4 vCPU, 8 GB RAM and a 40–80 GB disk**, and moves to a bigger plan as traffic grows. Our traffic is about 3M Page Views a month, sized at 5M for margin. At 5M a month for 13 months on one Site, the storage spike ([bench/storage-spike/RESULTS.md](../../bench/storage-spike/RESULTS.md)) met every latency budget on 4 CPUs: about 95 ms for the 7-day first load and about 1 s for a 90-day Chart. One query peaked at 142 MiB of memory, and Page Views took 3.6 GiB of disk. Resizing a cloud VM is a reboot, and moving to a new VM is a backup and restore, so this is cheap to change.
- **Caddy** terminates TLS with automatic Let's Encrypt certificates and routes by hostname. The apps only speak plain HTTP on the private Docker network, so anyone with their own proxy can drop Caddy. Only ports 22, 80 and 443 are open on the VM.
- **One ingest hostname for the whole install** (for example `rum.yourco.com`), called cross-origin; `text/plain` Beacons need no CORS preflight. Site keys and allowed hostnames (ADR 0006) do the gating. Proxying a same-origin path through a Site's own CDN is a docs recipe, not a product feature.
- **Releases are semver git tags.** GitHub Actions builds the `ingest` and `web` images for each tag and pushes them to GHCR. `compose.yaml` pins `RUM_VERSION` from `.env`, and the ClickHouse and Postgres image versions are pinned too and upgraded deliberately.
- **Migrations are forward-only and run by `rum migrate`**: the `@effect/sql` Migrator for Postgres and `ClickhouseMigrator` from `@effect/sql-clickhouse`. The `migrate` service runs it on every `docker compose up`, and `ingest` and `web` start only once it has succeeded.
- **Each release only adds to the schema.** Renames and drops wait for a later release, so the old images still run against the new schema and rolling back to the previous tag is always safe. ClickHouse `ALTER`s that rewrite large tables are called out in the release notes.
- **Upgrades** are run by hand with `./upgrade.sh`: it takes a Postgres dump, bumps `RUM_VERSION`, then runs `docker compose pull && docker compose up -d`. We accept a few seconds of ingest restart; Caddy retries for up to about 10s (`lb_try_duration`) so Beacons wait instead of failing, and ingest flushes its buffer on shutdown (ADR 0003).
- **Backups go to cheap S3-compatible storage** (for example a Hetzner Storage Box or Backblaze B2): `pg_dump` every hour, and ClickHouse native `BACKUP` nightly, incremental after the first full backup. We accept losing up to 24 hours of Page Views if the disk dies. Restoring is documented and tested.
- **Config and secrets live in one `.env` file** on the VM, with a committed `.env.example`. Apps read it through Effect `Config` and refuse to start if a required value is missing.
- **Local dev** runs only ClickHouse and Postgres in Docker (`compose.dev.yaml`, the same pinned versions). The apps run on the host through `pnpm dev`.

## Considered options

- **4–8 vCPU and 16 GB RAM for our own instance**, as first planned: sized for 50M Page Views a month, ten times our traffic.
- **2 vCPU and 4 GB RAM**: cheaper, but by the spike's estimate a 90-day Chart takes about 2–3 s, right at its 3 s budget, and ClickHouse would need tuning for low memory from day one.
- **Kubernetes with a Helm chart**: it brings rolling upgrades and scaling, but you need a cluster to run, and that is real work on its own. It can be added later when the ClickHouse scale-out path needs it, because the apps are plain containers configured by environment variables.
- **Managed ClickHouse or Postgres**: possible through `.env`, but not what we design or test for.
- **A first-party ingest subdomain per Site**: every Site would need its own DNS record and certificate, and a self-hosted hostname is unlikely to be on ad-block lists anyway.
- **Zero-downtime ingest with two replicas**: Compose does not do rolling restarts, and a few seconds of retried Beacons lose almost nothing.
- **Deploying on every tag from CI, or auto-updating with Watchtower**: these can come later. Manual upgrades mean no deploy key to store and keep the timing in our hands.
