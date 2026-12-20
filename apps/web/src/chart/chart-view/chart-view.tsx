import type { ChartDefinition } from "@rum/query";
import type { SiteId } from "@rum/site";
import { EChart } from "@rum/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { chartQuery } from "../chart-query.ts";
import { metricUnit } from "../metric-unit.ts";

export interface ChartViewProps {
  readonly siteId: SiteId;
  readonly chart: ChartDefinition;
  readonly label: string;
}

const pageViews = (count: number) =>
  count === 1 ? "1 Page View" : `${count.toLocaleString("en")} Page Views`;

/**
 * A Chart's time series, drawn once its query arrives. It suspends until
 * then, so wrap it in a Suspense that shows the Chart's skeleton.
 */
export function ChartView({ siteId, chart, label }: ChartViewProps) {
  const { data } = useSuspenseQuery(chartQuery(siteId, chart));
  return (
    <EChart
      label={label}
      yAxis={{ unit: metricUnit[chart.metric] }}
      series={[
        {
          name: chart.statistic,
          points: data.map((point) => ({
            time: point.intervalStart,
            value: point.p75,
            detail: pageViews(point.pageViews),
          })),
        },
      ]}
    />
  );
}
