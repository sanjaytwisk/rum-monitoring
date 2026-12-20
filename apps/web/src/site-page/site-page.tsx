import { ChartSkeleton } from "@rum/ui";
import { getRouteApi } from "@tanstack/react-router";
import { Suspense } from "react";
import { ChartView, lcpChart } from "../chart/index.ts";
import styles from "./site-page.module.css";

const sitePage = getRouteApi("/_signed-in/sites/$siteId");

const lcpLabel = "LCP p75, last 7 days";

/** One Site's page: its LCP Chart, streamed in after the page itself. */
export function SitePage() {
  const { site } = sitePage.useLoaderData();
  return (
    <section className={styles.page}>
      <h2 className={styles.name}>{site.name}</h2>
      <h3 className={styles.chartTitle}>{lcpLabel}</h3>
      <Suspense fallback={<ChartSkeleton label={lcpLabel} />}>
        <ChartView siteId={site.id} chart={lcpChart} label={lcpLabel} />
      </Suspense>
    </section>
  );
}
