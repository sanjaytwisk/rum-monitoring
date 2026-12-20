import type { Metric } from "@rum/query";

/**
 * The unit each Metric's values are shown in; CLS has none. Kept here rather
 * than in @rum/query, whose runtime code is server-only.
 */
export const metricUnit = {
  lcp: "ms",
  inp: "ms",
  cls: "",
  fcp: "ms",
  ttfb: "ms",
} as const satisfies Record<Metric, string>;
