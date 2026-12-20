import { guarded } from "./guarded.ts";
import { continueSession, endSession } from "./session.ts";

let consentedSessionId: string | undefined;

/**
 * The Session this page joined when the visitor consented, or `undefined`
 * without consent. Fixed by `consent(true)`, so a page kept open past the
 * Session's expiry stays in the Session it joined.
 */
export const sessionWithConsent = (): string | undefined => consentedSessionId;

/**
 * Tells the Collector whether the visitor consented to being linked into a
 * Session (ADR 0006). Without it, the Collector reads and writes nothing in
 * the browser. Consent is per page: call `consent(true)` on every page, as
 * consent managers do, best before the Page View's first Beacon (when the
 * page is first hidden), or that Page View stays without a Session.
 * `consent(true)` continues the Session and slides its expiry;
 * `consent(false)` deletes the `_rum_s` cookie at once. Never throws.
 */
export const consent = guarded((granted: boolean) => {
  // Only a real `true` grants consent, whatever an untyped page passes.
  // oxlint-disable-next-line typescript/no-unnecessary-boolean-literal-compare
  if (granted === true) {
    consentedSessionId = continueSession();
  } else {
    consentedSessionId = undefined;
    endSession();
  }
});
