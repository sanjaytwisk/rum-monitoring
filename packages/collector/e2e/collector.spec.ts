import type { Page } from "@playwright/test";
import {
  expect,
  setVisibility,
  waitForPaint,
  test,
  unreachableUrl,
  type ReceivedBeacon,
} from "./fixture/index.ts";

type MetricName = "lcp" | "inp" | "cls" | "fcp" | "ttfb";

/** The Metrics this browser can measure, from its own feature detection. */
const supportedMetrics = (page: Page): Promise<ReadonlyArray<MetricName>> =>
  page.evaluate(() => {
    const types = PerformanceObserver.supportedEntryTypes;
    const supported: Array<MetricName> = ["ttfb"];
    if (types.includes("paint")) supported.push("fcp");
    if (types.includes("largest-contentful-paint")) supported.push("lcp");
    if (types.includes("layout-shift")) supported.push("cls");
    if (
      types.includes("event") &&
      "interactionId" in PerformanceEventTiming.prototype
    ) {
      supported.push("inp");
    }
    return supported;
  });

/** The Beacons' bodies, each checked against ingest's Beacon schema. */
const bodies = (beacons: ReadonlyArray<ReceivedBeacon>) =>
  beacons.map((beacon) => {
    if (!beacon.decodes) {
      throw new Error(`Not a valid Beacon: ${JSON.stringify(beacon.body)}`);
    }
    return beacon.body ?? {};
  });

/** Waits until the newest Beacon carries every one of `metrics`. */
const latestWith = async (
  beacons: ReadonlyArray<ReceivedBeacon>,
  metrics: ReadonlyArray<MetricName>,
) => {
  await expect
    .poll(
      () => {
        const latest = bodies(beacons).at(-1) ?? {};
        return metrics.filter((metric) => !(metric in latest));
      },
      // INP can wait for the browser to be idle.
      { timeout: 10_000 },
    )
    .toEqual([]);
  return bodies(beacons).at(-1) ?? {};
};

test("hiding the page sends a Beacon with the Page View and each supported Metric", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  await page.goto(`${origin}/products/42?utm_source=mail&q=secret#reviews`);
  await waitForPaint(page);
  const supported = await supportedMetrics(page);
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  expect(ingest.beacons).toHaveLength(0);

  await setVisibility(page, "hidden");

  const beacon = await latestWith(
    ingest.beacons,
    supported.filter((metric) => metric !== "inp"),
  );
  expect(beacon).toMatchObject({
    siteKey: "fixture-site-key",
    hostname: "127.0.0.1",
    path: "/products/42",
    navigationType: "navigate",
  });
  expect(beacon["pageViewId"]).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  expect(beacon["seq"]).toBe(ingest.beacons.length);
  expect(beacon["startTime"]).toBe(Math.round(timeOrigin));
  expect(ingest.beacons.map((received) => received.contentType)).toEqual(
    ingest.beacons.map(() => "text/plain;charset=UTF-8"),
  );
});

test("after the page was hidden, new values send the whole Page View again with a higher seq", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  await page.goto(`${origin}/checkout`);
  await waitForPaint(page);
  const supported = await supportedMetrics(page);
  test.skip(
    !supported.includes("inp"),
    "Needs a Metric that only arrives after an interaction",
  );
  await setVisibility(page, "hidden");
  const first = await latestWith(
    ingest.beacons,
    supported.filter((metric) => metric !== "inp"),
  );
  expect(first).not.toHaveProperty("inp");

  await setVisibility(page, "visible");
  await page.click("#slow");

  const latest = await latestWith(ingest.beacons, supported);
  const sent = bodies(ingest.beacons);
  expect(sent.map((beacon) => beacon["seq"])).toEqual(
    sent.map((_, index) => index + 1),
  );
  expect(new Set(sent.map((beacon) => beacon["pageViewId"]))).toEqual(
    new Set([first["pageViewId"]]),
  );
  expect(latest).toMatchObject({ ...first, seq: sent.length });
  expect(latest["inp"]).toBeGreaterThanOrEqual(100);
});

test("a reload is a new Page View with its own id and load type", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  await page.goto(`${origin}/`);
  await waitForPaint(page);
  await setVisibility(page, "hidden");
  await expect.poll(() => ingest.beacons.length).toBeGreaterThan(0);
  const first = bodies(ingest.beacons).at(-1) ?? {};

  await page.reload();
  await waitForPaint(page);
  await setVisibility(page, "hidden");

  await expect
    .poll(() => bodies(ingest.beacons).at(-1)?.["navigationType"])
    .toBe("reload");
  const reloaded = bodies(ingest.beacons).at(-1) ?? {};
  expect(first["navigationType"]).toBe("navigate");
  expect(reloaded["pageViewId"]).not.toBe(first["pageViewId"]);
  expect(reloaded["seq"]).toBe(1);
});

test("going back loads a new Page View with the back_forward load type", async ({
  page,
  ingest,
  startSite,
}) => {
  const origin = await startSite(ingest.url);
  await page.goto(`${origin}/list`);
  await page.goto(`${origin}/detail`);

  await page.goBack();
  await waitForPaint(page);
  await setVisibility(page, "hidden");

  await expect
    .poll(() => bodies(ingest.beacons).at(-1)?.["navigationType"])
    .toBe("back_forward");
  expect(bodies(ingest.beacons).at(-1)).toMatchObject({
    path: "/list",
    seq: 1,
  });
});

test("when sendBeacon refuses a Beacon, fetch sends it as text/plain", async ({
  page,
  ingest,
  startSite,
}) => {
  // `sendBeacon` returns false when the browser won't queue the body.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "sendBeacon", {
      configurable: true,
      value: () => false,
    });
  });
  const origin = await startSite(ingest.url);
  await page.goto(`${origin}/`);
  await waitForPaint(page);

  await setVisibility(page, "hidden");

  await expect.poll(() => ingest.beacons.length).toBeGreaterThan(0);
  expect(ingest.beacons[0]?.contentType).toBe("text/plain;charset=UTF-8");
  expect(bodies(ingest.beacons)[0]).toMatchObject({
    siteKey: "fixture-site-key",
    seq: 1,
  });
});

const failingSendBeacon = {
  "sendBeacon queues it": null,
  "sendBeacon refuses it": () => false,
  "sendBeacon throws": () => {
    throw new TypeError("sendBeacon failed");
  },
};

for (const [name, sendBeacon] of Object.entries(failingSendBeacon)) {
  test(`an unreachable endpoint never throws into the host page (${name})`, async ({
    page,
    startSite,
  }) => {
    const errors: Array<Error> = [];
    page.on("pageerror", (error) => errors.push(error));
    if (sendBeacon !== null) {
      await page.addInitScript(`
        Object.defineProperty(Navigator.prototype, "sendBeacon", {
          configurable: true,
          value: ${sendBeacon.toString()},
        });
      `);
    }
    const origin = await startSite(await unreachableUrl());
    await page.goto(`${origin}/`);
    await waitForPaint(page);

    await setVisibility(page, "hidden");
    await setVisibility(page, "visible");
    await page.click("#slow");
    await setVisibility(page, "hidden");
    // Long enough for a failed `fetch` to reject.
    await page.waitForTimeout(1_000);

    expect(errors).toEqual([]);
  });
}
