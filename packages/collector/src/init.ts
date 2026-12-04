import { guarded } from "./guarded.ts";
import { observePageView } from "./observe-page-view.ts";

/**
 * Starts the Collector on this page with the Site key and the ingest URL.
 * Never throws.
 */
export const init = guarded(observePageView);
