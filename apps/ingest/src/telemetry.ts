import { Config, Effect, Layer, Option } from "effect";
import { FetchHttpClient } from "effect/http";
import { Otlp } from "effect/observability";

/**
 * OpenTelemetry export of ingest's spans, metrics and logs, switched on only
 * by `OTEL_EXPORTER_OTLP_ENDPOINT` (ADR 0012). Without it, nothing is
 * exported and nothing extra runs.
 */
export const Telemetry = Layer.unwrap(
  Effect.gen(function* () {
    const endpoint = yield* Config.option(
      Config.URL("OTEL_EXPORTER_OTLP_ENDPOINT"),
    );
    return Option.match(endpoint, {
      onNone: () => Layer.empty,
      onSome: (baseUrl) =>
        Otlp.layerJson({
          baseUrl: baseUrl.href,
          resource: { serviceName: "rum-ingest" },
        }).pipe(
          // Its own client, so exports never go through anything ingest uses.
          Layer.provide(FetchHttpClient.layer),
        ),
    });
  }),
);
