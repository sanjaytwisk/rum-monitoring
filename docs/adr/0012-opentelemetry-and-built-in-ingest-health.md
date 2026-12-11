---
status: accepted
---

# OpenTelemetry and Prometheus outputs from day one, plus a built-in Ingest health page

The tool must be observable without paying for or running a monitoring stack, while staying ready for Datadog, Grafana or any other backend later with no code change. So the apps only emit open formats, and the health that matters most (are Beacons arriving and being stored?) is shown in the product itself.

## Decisions

- **Every counter and timer is an Effect `Metric`, defined once.** Examples are Beacons accepted, rejected by reason and dropped, buffer depth and flush latency (ADR 0003). The same values feed the three outputs below.
- **OpenTelemetry through Effect's built-in OTLP exporter** (`effect/observability`, which needs no OpenTelemetry SDK; amended from `@effect/opentelemetry`) in `ingest` and `web` from the start: spans, metrics and logs. Export is off by default and switches on, for all three signals at once, by setting `OTEL_EXPORTER_OTLP_ENDPOINT` (Datadog Agent, Grafana Alloy or any OTLP collector). The per-signal `OTEL_*` variables are not read.
- **`/metrics` in Prometheus format** on both apps, on the internal network only. Caddy does not expose it.
- **Ingest health in the dashboard.** About once a minute, each ingest instance writes one row of counter values (overall and per Site) to a small ClickHouse table. The Admin area shows them with history, which also answers "is this Site's Collector sending data?". It follows the same 13-month TTL as Page Views.
- **A public `/healthz`** on both apps (and `/readyz` for the Compose health checks), checked by a free external uptime pinger. The tool cannot report its own death.
- **Structured JSON logs on stdout**, read with `docker compose logs`. Ingest logs per batch and per error, never per Beacon, so log volume stays small if a paid log backend is added later.
- **No monitoring stack ships in v1.** Recipes for the Datadog Agent and for Prometheus + Grafana go in the docs.

## Considered options

- **Only the built-in page**: it is the cheapest, but adding OpenTelemetry later would mean touching every module.
- **Shipping Prometheus and Grafana in the Compose stack**: more containers to look after, for a single VM that the built-in page already covers.
- **A vendor SDK such as Datadog's**: it ties every install to one paid service.
