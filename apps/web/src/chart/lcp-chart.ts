import type { ChartDefinition } from "@rum/query";

/** The one fixed Chart of the walking skeleton: LCP p75 over the last week. */
export const lcpChart = {
  metric: "lcp",
  statistic: "p75",
  period: { type: "relative", days: 7 },
  view: { type: "timeseries" },
} as const satisfies ChartDefinition;
