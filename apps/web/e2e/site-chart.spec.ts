import { expect, test, type Page, type Request } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { admin } from "./admin.ts";
import { clickHouseContainerEnv, site } from "./site.ts";

const lcpLabel = "LCP p75, last 7 days";

const signIn = async (page: Page) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");
};

/** Stops or resumes every process in the ClickHouse container. */
const docker = (command: "pause" | "unpause") => {
  const container = process.env[clickHouseContainerEnv];
  if (container === undefined) {
    throw new Error(`Global setup sets ${clickHouseContainerEnv}`);
  }
  execFileSync("docker", [command, container]);
};

test("a signed-in User opens a Site and sees the LCP Chart draw", async ({
  page,
}) => {
  await signIn(page);

  await page.getByRole("link", { name: site.name }).click();

  await expect(page.getByRole("heading", { name: site.name })).toBeVisible();
  const chart = page.getByRole("img", { name: lcpLabel });
  await expect(chart).toHaveAttribute("data-drawn");
  await expect(chart.locator("canvas")).toBeVisible();
});

test("the Site page renders while ClickHouse is slow, and its skeleton keeps the Chart's size", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("link", { name: site.name }).click();
  await expect(page).toHaveURL(/\/sites\//);
  const sitePage = page.url();

  docker("pause");
  let paused = true;
  try {
    // The document is still streaming, so wait for its first bytes only.
    await page.goto(sitePage, { waitUntil: "commit" });
    await expect(page.getByRole("heading", { name: site.name })).toBeVisible();
    const skeleton = page.getByRole("img", { name: lcpLabel });
    await expect(skeleton).toHaveAttribute("aria-busy", "true");
    const skeletonBox = await skeleton.boundingBox();

    docker("unpause");
    paused = false;

    const chart = page.getByRole("img", { name: lcpLabel });
    await expect(chart).toHaveAttribute("data-drawn");
    expect(await chart.boundingBox()).toEqual(skeletonBox);
  } finally {
    if (paused) docker("unpause");
  }
});

/** The export a server function URL names: its id is base64url JSON. */
const serverFnName = (url: string): string => {
  const [, id] = new URL(url).pathname.split("/_serverFn/");
  if (id === undefined) return "";
  const decoded: unknown = JSON.parse(Buffer.from(id, "base64url").toString());
  return typeof decoded === "object" &&
    decoded !== null &&
    "export" in decoded &&
    typeof decoded.export === "string"
    ? decoded.export.replace(/_createServerFn_handler$/, "")
    : "";
};

test("Site and Chart data is refused without a sign-in", async ({
  page,
  playwright,
}) => {
  const dataFns = new Set(["sitesFn", "siteFn", "chartFn"]);
  const calls: Array<Request> = [];
  page.on("request", (request) => {
    if (dataFns.has(serverFnName(request.url()))) calls.push(request);
  });
  await signIn(page);
  await page.getByRole("link", { name: site.name }).click();
  await expect(page.getByRole("img", { name: lcpLabel })).toHaveAttribute(
    "data-drawn",
  );
  expect(new Set(calls.map((call) => serverFnName(call.url())))).toEqual(
    dataFns,
  );

  // The same calls again, from a client that never signed in.
  const signedOut = await playwright.request.newContext();
  for (const call of calls) {
    const { cookie: _cookie, ...headers } = await call.allHeaders();
    const response = await signedOut.fetch(call.url(), {
      method: call.method(),
      headers,
      ...(call.postData() === null ? {} : { data: call.postData() }),
    });
    // A server function answers a failure with 200 and the error as its body.
    const body = await response.text();
    expect(body, serverFnName(call.url())).toContain('"error"');
    expect(body).not.toContain(site.name);
    expect(body).not.toContain("pageViews");
  }
  await signedOut.dispose();
});
