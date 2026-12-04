import { guarded } from "./guarded.ts";
import { observePageView } from "./page-view.ts";
import { sendBeacon } from "./send-beacon.ts";

export interface InitOptions {
  /** The Site's key, from `rum site create`. */
  readonly siteKey: string;
  /** Where ingest accepts Beacons. */
  readonly ingestUrl: string;
}

/** Starts the Collector on this page. Never throws. */
export const init = guarded(({ siteKey, ingestUrl }: InitOptions): void => {
  observePageView({ siteKey, send: (body) => sendBeacon(ingestUrl, body) });
});
