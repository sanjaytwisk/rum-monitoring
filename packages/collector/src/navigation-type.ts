import type { Beacon } from "@rum/beacon";

type NavigationType = (typeof Beacon.Encoded)["navigationType"];

/**
 * How the page was loaded, from Navigation Timing. A prerendered page counts
 * as `navigate` until prerenders become Page Views of their own (M2).
 */
export const navigationType = (): NavigationType => {
  const [entry] = performance.getEntriesByType("navigation");
  const type =
    entry instanceof PerformanceNavigationTiming ? entry.type : undefined;
  return type === "reload" || type === "back_forward" ? type : "navigate";
};
