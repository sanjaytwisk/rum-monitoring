import type { Beacon } from "@rum/beacon";
import {
  onCLS,
  onFCP,
  onINP,
  onLCP,
  onTTFB,
  type MetricType,
} from "web-vitals";
import { guarded } from "./guarded.ts";
import { navigationType } from "./navigation-type.ts";
import { newPageViewId } from "./page-view-id.ts";
import { sendBeacon } from "./send-beacon.ts";

type BeaconJson = typeof Beacon.Encoded;
type MetricKey = "lcp" | "inp" | "cls" | "fcp" | "ttfb";

const metricKeys: Record<MetricType["name"], MetricKey> = {
  LCP: "lcp",
  INP: "inp",
  CLS: "cls",
  FCP: "fcp",
  TTFB: "ttfb",
};

/**
 * Values after these belong to a Page View of their own (M2), not to the full
 * page load. A denylist, because older browsers report no navigation type.
 */
const separatePageViewTypes: ReadonlySet<MetricType["navigationType"]> =
  new Set(["back-forward-cache", "restore", "soft-navigation"]);

export interface PageViewOptions {
  /** The Site key, from `rum site create`. */
  readonly siteKey: string;
  /** Where ingest accepts Beacons. */
  readonly ingestUrl: string;
}

/**
 * Observes the full page load as one Page View and keeps its cumulative
 * state (ADR 0004). The first Beacon goes out when the page is hidden; after
 * that, every new value sends the whole state again with the next `seq`.
 */
export const observePageView = ({
  siteKey,
  ingestUrl,
}: PageViewOptions): void => {
  const pageView: Omit<BeaconJson, "seq"> = {
    siteKey,
    pageViewId: newPageViewId(),
    startTime: Math.round(performance.timeOrigin),
    hostname: location.hostname,
    // `pathname` never holds the query string or the fragment.
    path: location.pathname,
    navigationType: navigationType(),
  };
  const metrics: { [Key in MetricKey]?: number } = {};
  let seq = 0;
  let hiddenOnce = false;

  const sendState = () => {
    seq += 1;
    const beacon: BeaconJson = { ...pageView, ...metrics, seq };
    sendBeacon(ingestUrl, JSON.stringify(beacon));
  };

  const record = guarded((metric: MetricType) => {
    if (separatePageViewTypes.has(metric.navigationType)) return;
    metrics[metricKeys[metric.name]] = metric.value;
    if (hiddenOnce) sendState();
  });

  // Every change is recorded, so the state is always the newest.
  const options = { reportAllChanges: true };
  onTTFB(record, options);
  onFCP(record, options);
  onLCP(record, options);
  onCLS(record, options);
  onINP(record, options);

  // web-vitals listens on `window` in the capture phase, so its final values
  // for the page being hidden are recorded before this listener sends them.
  document.addEventListener(
    "visibilitychange",
    guarded(() => {
      if (document.visibilityState === "hidden") {
        hiddenOnce = true;
        sendState();
      }
    }),
  );
};
