import type { ChartDefinition } from "@rum/query";
import type { SiteId } from "@rum/site";
import { queryOptions } from "@tanstack/react-query";
import { chartFn } from "./chart-fn.ts";

/** One Chart of one Site, as a loader starts it and a Chart reads it. */
export const chartQuery = (siteId: SiteId, chart: ChartDefinition) =>
  queryOptions({
    queryKey: ["chart", siteId, chart],
    queryFn: () => chartFn({ data: { siteId, chart } }),
  });
