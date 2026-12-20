import { expect, test, type Page } from "@playwright/test";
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
