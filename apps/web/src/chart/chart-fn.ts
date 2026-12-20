import { ChartDefinition, TimeseriesPoint, runChart } from "@rum/query";
import { SiteId, findSite } from "@rum/site";
import { createServerFn } from "@tanstack/react-start";
import { Data, Effect, Schema } from "effect";
import { runtime } from "../runtime.ts";
import { requireSignedIn } from "../sign-in/index.ts";

const ChartInput = Schema.Struct({ siteId: SiteId, chart: ChartDefinition });

class SiteNotFound extends Data.TaggedError("SiteNotFound")<{
  readonly siteId: SiteId;
}> {}

const encodePoints = Schema.encodeEffect(Schema.Array(TimeseriesPoint));

/**
 * Runs a Chart definition for a Site. The browser sends the definition, never
 * SQL (ADR 0009); interval starts come back as epoch milliseconds.
 */
export const chartFn = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(ChartInput))
  .handler(({ data }) =>
    requireSignedIn().pipe(
      Effect.andThen(findSite(data.siteId)),
      Effect.flatMap(
        Effect.fromOption(() => new SiteNotFound({ siteId: data.siteId })),
      ),
      Effect.flatMap((site) => runChart(site, data.chart)),
      Effect.flatMap(encodePoints),
      runtime.runPromise,
    ),
  );
