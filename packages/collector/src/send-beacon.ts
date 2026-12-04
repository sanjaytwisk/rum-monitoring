/**
 * Sends a Beacon body as `text/plain`, which needs no CORS preflight.
 * `sendBeacon` survives the page unloading; when it refuses the body or
 * throws, `fetch` with `keepalive` does the same. A failed `fetch` is
 * ignored rather than left as an unhandled rejection in the host page.
 */
export const sendBeacon = (url: string, body: string): void => {
  try {
    if (navigator.sendBeacon(url, body)) return;
  } catch {
    // Try `fetch` instead.
  }
  fetch(url, {
    method: "POST",
    body,
    headers: { "content-type": "text/plain;charset=UTF-8" },
    keepalive: true,
    // Ingest answers without CORS headers, and the response is never read.
    mode: "no-cors",
    credentials: "omit",
  }).catch(() => {});
};
