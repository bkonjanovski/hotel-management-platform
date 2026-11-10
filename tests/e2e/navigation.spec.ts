import { test, expect } from "@playwright/test";
test.use({ serviceWorkers: "block" });
test("mobile tabs switch without a server roundtrip and retain calendar state", async ({
  page,
}, testInfo) => {
  test.setTimeout(60000);
  test.skip(
    !process.env.E2E_EMAIL || !process.env.E2E_PASSWORD,
    "Requires a synthetic test identity",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(process.env.E2E_EMAIL!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(
    page.getByRole("navigation", { name: "Primary navigation" }),
  ).toBeVisible({ timeout: 20000 });
  await page.goto("/calendar");
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await page.getByRole("button", { name: "Next period", exact: true }).click();
  const calendarMonth = await page.locator(".calendar-panel h2").innerText();
  const serverRequests: string[] = [];
  let holdRefresh = false;
  let releaseRefresh = () => {};
  const heldRefresh = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      request.method() === "GET" &&
      (url.searchParams.has("_rsc") || url.pathname === "/api/workspace")
    ) {
      serverRequests.push(url.pathname);
      if (holdRefresh) {
        await heldRefresh;
        await route.continue();
        return;
      }
      await route.abort();
      return;
    }
    await route.continue();
  });
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  const timings: Record<string, number> = {};
  for (const [label, path, title] of [
    ["Reservations", "/reservations", "Reservations"],
    ["Overview", "/", "Your property, at a glance."],
    ["Calendar", "/calendar", "Every stay. One clear view."],
  ]) {
    const start = Date.now();
    await nav.getByRole("link", { name: label, exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: title, exact: true }),
    ).toBeVisible({ timeout: 1000 });
    await expect(page).toHaveURL(new RegExp(`${path === "/" ? "/" : path}$`));
    timings[label] = Date.now() - start;
  }
  await expect(
    page.getByRole("button", { name: "Month", exact: true }),
  ).toHaveClass(/selected/);
  await expect(page.locator(".calendar-panel h2")).toHaveText(calendarMonth);
  await page.goBack();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Your property, at a glance.",
    }),
  ).toBeVisible({ timeout: 1000 });
  await page.goForward();
  await expect(page.locator(".calendar-panel h2")).toHaveText(calendarMonth);
  const start = Date.now();
  await nav.getByRole("button", { name: "More", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "More options" });
  await expect(menu).toBeVisible({ timeout: 500 });
  timings.More = Date.now() - start;
  await menu.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Workspace settings" }),
  ).toBeVisible({ timeout: 1000 });
  expect(serverRequests).toEqual([]);
  // An aged snapshot must refresh without making subsequent tabs wait for it.
  holdRefresh = true;
  const refreshed = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/workspace" &&
      response.status() === 200,
  );
  await page.evaluate(() => {
    const original = Date.now;
    const visibility = Object.getOwnPropertyDescriptor(
      document,
      "visibilityState",
    );
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    Object.defineProperty(window, "__restoreNavigationClock", {
      value: () => {
        Date.now = original;
        if (visibility)
          Object.defineProperty(document, "visibilityState", visibility);
        else Reflect.deleteProperty(document, "visibilityState");
      },
      configurable: true,
    });
    Date.now = () => original() + 31000;
  });
  try {
    await nav.getByRole("link", { name: "Calendar", exact: true }).click();
    await expect.poll(() => serverRequests.length).toBeGreaterThan(0);
    await nav.getByRole("link", { name: "Reservations", exact: true }).click();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Reservations",
        exact: true,
      }),
    ).toBeVisible({ timeout: 1000 });
    await page
      .getByRole("textbox", { name: "Search reservations" })
      .fill("Synthetic Guest");
    await nav.getByRole("button", { name: "More", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "More options" }),
    ).toBeVisible({ timeout: 500 });
    await page
      .getByRole("dialog", { name: "More options" })
      .getByRole("button", { name: "Close dialog" })
      .click();
    await expect(page.locator(".app-shell")).toHaveAttribute(
      "aria-busy",
      "true",
    );
  } finally {
    await page.evaluate(() => {
      const restore = Reflect.get(window, "__restoreNavigationClock");
      if (typeof restore === "function") restore();
    });
    releaseRefresh();
    await page.unrouteAll({ behavior: "wait" });
  }
  await refreshed;
  await expect(page.locator(".app-shell")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await expect(
    page.getByRole("textbox", { name: "Search reservations" }),
  ).toHaveValue("Synthetic Guest");
  await nav.getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(page.locator(".calendar-panel h2")).toHaveText(calendarMonth);
  await testInfo.attach("tab-response-times", {
    body: JSON.stringify({
      milliseconds: timings,
      foregroundServerRequests: 0,
      backgroundRefreshRequests: serverRequests.length,
    }),
    contentType: "application/json",
  });
});
