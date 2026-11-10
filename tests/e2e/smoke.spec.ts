import { test, expect } from "@playwright/test";
test("workspace refresh endpoint denies anonymous access", async ({
  request,
}) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "Requires configured auth");
  const response = await request.get("/api/workspace");
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toContain("no-store");
});
test("configured workspace redirects signed-out visitors to login", async ({
  page,
}) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "Requires configured auth");
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});
test("health endpoint is available", async ({ request }) => {
  expect((await request.get("/api/health")).ok()).toBeTruthy();
});
test("login is accessible and supports signup mode", async ({ page }) => {
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Create an account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Make room for better days." }),
  ).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
});
test("invalid availability feed token does not return calendar data", async ({
  request,
}) => {
  expect((await request.get("/api/feeds/invalid")).status()).toBe(404);
});
test("unconfigured workspace is honest about setup", async ({ page }) => {
  test.skip(
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    "Only applies before Supabase setup",
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Your next chapter/ }),
  ).toBeVisible();
});

test("login stays usable on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in →", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
