import type { Page } from "@playwright/test";
import {
  browserStorage,
  expect,
  sessionCookie,
  setConsent,
  setVisibility,
  test,
  waitForPaint,
  type ReceivedBeacon,
} from "./fixture/index.ts";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Waits for the first Beacon of a Page View not seen in `beacons` before. */
const newPageViewBeacon = async (
  beacons: ReadonlyArray<ReceivedBeacon>,
  seen: ReadonlySet<unknown>,
) => {
  await expect
    .poll(() => beacons.some((each) => !seen.has(each.body?.["pageViewId"])))
    .toBe(true);
  const received = beacons.find((each) => !seen.has(each.body?.["pageViewId"]));
  expect(received?.decodes).toBe(true);
  return received?.body ?? {};
};

/**
 * Loads a page of the Site, calls `consent(granted)` unless it is undefined,
 * and hides the page, which sends the new Page View's first Beacon.
 */
const viewPage = async (
  page: Page,
  url: string,
  beacons: ReadonlyArray<ReceivedBeacon>,
  granted?: boolean,
) => {
  const seen = new Set(beacons.map((each) => each.body?.["pageViewId"]));
  await page.goto(url);
  await waitForPaint(page);
  if (granted !== undefined) await setConsent(page, granted);
  await setVisibility(page, "hidden");
  return newPageViewBeacon(beacons, seen);
};

test("without a consent call, nothing is stored in the browser and Beacons carry no Session", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);

  const beacon = await viewPage(page, `${origin}/`, ingest.beacons);

  expect(beacon).not.toHaveProperty("sessionId");
  expect(await browserStorage(page)).toEqual({
    cookies: [],
    storage: { local: [], session: [] },
  });
});

test("after consent(true), _rum_s holds the Session id that Beacons carry", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);

  const first = await viewPage(page, `${origin}/`, ingest.beacons, true);
  const cookie = await sessionCookie(page);
  const second = await viewPage(page, `${origin}/next`, ingest.beacons, true);

  expect(cookie?.value).toMatch(uuid);
  expect(cookie).toMatchObject({ path: "/", sameSite: "Lax" });
  expect(first["sessionId"]).toBe(cookie?.value);
  expect(second["sessionId"]).toBe(cookie?.value);
  expect(second["pageViewId"]).not.toBe(first["pageViewId"]);
});

test("consent(false) deletes _rum_s at once, and later Page Views carry no Session", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  await viewPage(page, `${origin}/`, ingest.beacons, true);
  expect(await sessionCookie(page)).toBeDefined();

  await setConsent(page, false);
  expect(await sessionCookie(page)).toBeUndefined();

  const later = await viewPage(page, `${origin}/next`, ingest.beacons, false);
  expect(later).not.toHaveProperty("sessionId");
  expect(await sessionCookie(page)).toBeUndefined();
});

test("a Page View that sent a Beacon before consent(true) is never linked to the Session", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  const before = await viewPage(page, `${origin}/`, ingest.beacons);
  expect(before).not.toHaveProperty("sessionId");

  await setConsent(page, true);
  await setVisibility(page, "visible");
  await setVisibility(page, "hidden");

  await expect
    .poll(() => ingest.beacons.filter((each) => each.body?.["seq"] === 2))
    .toHaveLength(1);
  expect(await sessionCookie(page)).toBeDefined();
  expect(
    ingest.beacons.filter(
      (each) => each.body !== null && "sessionId" in each.body,
    ),
  ).toEqual([]);
});

test("each Page View slides the Session's 30-minute expiry", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  await viewPage(page, `${origin}/`, ingest.beacons, true);
  const first = await sessionCookie(page);
  expect((first?.expires ?? 0) - Date.now() / 1000).toBeCloseTo(30 * 60, -1);

  await page.waitForTimeout(1_500);
  await viewPage(page, `${origin}/next`, ingest.beacons, true);
  const slid = await sessionCookie(page);

  expect(slid?.value).toBe(first?.value);
  expect(slid?.expires).toBeGreaterThan(first?.expires ?? Infinity);
});

test("a Page View's first Beacon leaves the Session's expiry alone", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  const seen = new Set<unknown>();
  await page.goto(`${origin}/`);
  await waitForPaint(page);
  await setConsent(page, true);
  const atConsent = await sessionCookie(page);

  await page.waitForTimeout(1_500);
  await setVisibility(page, "hidden");
  const beacon = await newPageViewBeacon(ingest.beacons, seen);

  expect(beacon["sessionId"]).toBe(atConsent?.value);
  expect((await sessionCookie(page))?.expires).toBe(atConsent?.expires);
});

test("a Page View kept open past the Session's expiry stays in the Session it joined", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  const first = await viewPage(page, `${origin}/`, ingest.beacons, true);
  const seen = new Set(ingest.beacons.map((each) => each.body?.["pageViewId"]));
  await page.goto(`${origin}/next`);
  await waitForPaint(page);
  await setConsent(page, true);
  // Stands in for reading the page for over 30 minutes: by then the browser
  // has dropped the cookie, as its Max-Age says.
  await page.context().clearCookies({ name: "_rum_s" });

  await setVisibility(page, "hidden");
  const long = await newPageViewBeacon(ingest.beacons, seen);

  expect(long["sessionId"]).toBe(first["sessionId"]);
  expect(await sessionCookie(page)).toBeUndefined();
});

test("a Page View after 30 minutes of inactivity starts a new Session", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  const first = await viewPage(page, `${origin}/`, ingest.beacons, true);
  // Stands in for 30 minutes without a Page View: by then the browser has
  // dropped the cookie, as its Max-Age says.
  await page.context().clearCookies({ name: "_rum_s" });

  const later = await viewPage(page, `${origin}/next`, ingest.beacons, true);

  expect(later["sessionId"]).toMatch(uuid);
  expect(later["sessionId"]).not.toBe(first["sessionId"]);
  expect((await sessionCookie(page))?.value).toBe(later["sessionId"]);
});
