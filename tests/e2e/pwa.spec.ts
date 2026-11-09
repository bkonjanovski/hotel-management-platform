import { test, expect } from "@playwright/test";
test("install manifest and platform icons are available", async ({
  page,
  request,
}) => {
  await page.addInitScript(() =>
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    }),
  );
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    name: "Staydesk",
    start_url: "/",
    scope: "/",
    display: "standalone",
  });
  for (const icon of manifest.icons) {
    expect((await request.get(icon.src)).ok()).toBeTruthy();
  }
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sizes: "192x192" }),
      expect.objectContaining({ sizes: "512x512", purpose: "maskable" }),
    ]),
  );
  await page.goto("/login");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/icons/apple-touch-icon.png",
  );
  await page.getByRole("button", { name: "Install app", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Install Staydesk" }),
  ).toBeVisible();
});
test("offline fallback caches no authenticated pages or API data", async ({
  page,
  context,
}) => {
  test.skip(
    process.env.PLAYWRIGHT_PRODUCTION !== "true",
    "Service workers run in production builds",
  );
  await page.goto("/login");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  await page.evaluate(() => fetch("/api/health"));
  const cached = await page.evaluate(async () => {
    const paths: string[] = [];
    for (const key of await caches.keys()) {
      const cache = await caches.open(key);
      for (const request of await cache.keys())
        paths.push(new URL(request.url).pathname);
    }
    return paths;
  });
  expect(cached).toContain("/offline.html");
  expect(cached).not.toContain("/login");
  expect(cached.some((path) => path.startsWith("/api/"))).toBe(false);
  expect(
    cached.every(
      (path) => path === "/offline.html" || path.startsWith("/icons/"),
    ),
  ).toBe(true);
  await page
    .getByRole("combobox", { name: "Language / Јазик" })
    .selectOption("mk");
  await context.setOffline(true);
  try {
    await page.goto("/calendar");
    await expect(
      page.getByRole("heading", { name: "Немате интернет-врска." }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Обиди се повторно" }),
    ).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
