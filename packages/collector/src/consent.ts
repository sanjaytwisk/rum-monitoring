import { guarded } from "./guarded.ts";
import { continueSession, endSession } from "./session.ts";

let consentGiven = false;

/** Whether the visitor has consented on this page. */
export const hasConsent = (): boolean => consentGiven;

/**
 * Tells the Collector whether the visitor consented to being linked into a
 * Session (ADR 0006). Without it, the Collector reads and writes nothing in
 * the browser. Consent is per page: call `consent(true)` on every page, as
 * consent managers do, best before the Page View's first Beacon (when the
 * page is first hidden), or that Page View stays without a Session.
 * `consent(false)` deletes the `_rum_s` cookie at once. Never throws.
 */
export const consent = guarded((granted: boolean) => {
  // Only a real `true` grants consent, whatever an untyped page passes.
  // oxlint-disable-next-line typescript/no-unnecessary-boolean-literal-compare
  consentGiven = granted === true;
  if (consentGiven) continueSession();
  else endSession();
});
