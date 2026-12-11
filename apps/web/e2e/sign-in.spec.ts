import { expect, test } from "@playwright/test";
import { admin } from "./admin.ts";

test("a signed-out visit to any page redirects to sign-in", async ({
  page,
}) => {
  for (const path of ["/", "/sites", "/no/such/page"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/sign-in");
    await expect(
      page.getByRole("heading", { name: "Sign in to RUM Monitoring" }),
    ).toBeVisible();
  }
});

test("the Admin signs in, stays signed in across a refresh, and signs out", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(admin.email.toUpperCase());
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText(`Signed in as ${admin.email}`)).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL("/");
  await expect(page.getByText(`Signed in as ${admin.email}`)).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");

  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
});

test("a wrong password and an unknown email show the same error", async ({
  page,
}) => {
  const attempts = [
    { email: admin.email, password: "not the password" },
    { email: "nobody@example.com", password: admin.password },
  ];
  for (const attempt of attempts) {
    await page.goto("/sign-in");
    await page.getByLabel("Email address").fill(attempt.email);
    await page.getByLabel("Password").fill(attempt.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("alert")).toHaveText(
      "Wrong email address or password.",
    );
    await expect(page).toHaveURL("/sign-in");
  }
});

test("the sign-in cookie is HttpOnly, SameSite=Lax and expires", async ({
  page,
  context,
}) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");

  const cookies = await context.cookies();
  expect(cookies).toHaveLength(1);
  expect(cookies[0]).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  expect(cookies[0]?.expires).toBeGreaterThan(Date.now() / 1000);
});
