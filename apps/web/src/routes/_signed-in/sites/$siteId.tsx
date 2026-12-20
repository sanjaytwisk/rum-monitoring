import { createFileRoute, notFound } from "@tanstack/react-router";
import { chartQuery, lcpChart } from "../../../chart/index.ts";
import { siteFn } from "../../../site/index.ts";
import { SitePage } from "../../../site-page/index.ts";

export const Route = createFileRoute("/_signed-in/sites/$siteId")({
  loader: async ({ params, context }) => {
    const site = await siteFn({ data: { siteId: params.siteId } });
    if (site === null) {
      throw notFound();
    }
    // Started, never awaited: the page renders without waiting for
    // ClickHouse, and the Chart streams in when it is ready (ADR 0008).
    void context.queryClient.prefetchQuery(chartQuery(site.id, lcpChart));
    return { site };
  },
  component: SitePage,
});
