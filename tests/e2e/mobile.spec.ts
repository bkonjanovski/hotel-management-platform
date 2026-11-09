import { test, expect } from "@playwright/test";
test("phone navigation, responsive pages, and forms support touch screens", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(120000);
  test.skip(
    !process.env.E2E_EMAIL || !process.env.E2E_PASSWORD,
    "Requires synthetic test identity",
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
  ).toBeVisible();
  const more = page.getByRole("button", { name: "More", exact: true });
  const bounds = await more.boundingBox();
  expect(bounds?.height).toBeGreaterThanOrEqual(44);
  expect(bounds?.width).toBeGreaterThanOrEqual(44);
  await more.click();
  await page
    .getByRole("dialog", { name: "More options" })
    .getByRole("link", { name: "Settings", exact: true })
    .click();
  await expect(page).toHaveURL(/\/settings$/);
  for (const width of [320, 390, 768, 844, 1024]) {
    await page.setViewportSize({
      width,
      height: width === 844 ? 390 : width === 1024 ? 768 : 844,
    });
    for (const path of [
      "/",
      "/calendar",
      "/reservations",
      "/properties",
      "/channels",
      "/settings",
    ]) {
      await page.goto(path);
      await expect(page.locator(".main-content")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        `${width}px overflow at ${path}`,
      ).toBe(true);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/reservations");
  await expect(page.locator(".reservation-table")).not.toBeVisible();
  await expect(page.locator(".reservation-cards")).toBeVisible();
  await page
    .getByRole("button", { name: "New reservation", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Reservation details" });
  await expect(dialog).toBeVisible();
  expect(
    await dialog
      .getByLabel("Guest name")
      .evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  await context.setOffline(true);
  try {
    await expect(dialog.getByRole("status")).toContainText("You're offline.");
    await expect(
      dialog.getByRole("button", { name: "Save changes" }),
    ).toBeDisabled();
  } finally {
    await context.setOffline(false);
  }
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByRole("combobox", { name: "Language / Јазик" })
    .selectOption("mk");
  await expect(
    page.getByRole("navigation", { name: "Главна навигација" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("mobile-macedonian-reservations.png"),
    fullPage: true,
  });
});
