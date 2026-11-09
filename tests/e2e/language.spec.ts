import { test, expect } from "@playwright/test";
test("Macedonian language persists across reload and can return to English", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("language-test@example.test");
  await page
    .getByRole("combobox", { name: "Language / Јазик" })
    .selectOption("mk");
  await expect(
    page.getByRole("heading", { name: "Добредојдовте повторно." }),
  ).toBeVisible();
  await expect(page.getByLabel("Адреса за е-пошта")).toHaveValue(
    "language-test@example.test",
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "mk");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Добредојдовте повторно." }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("combobox", { name: "Language / Јазик" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("combobox", { name: "Language / Јазик" })
    .selectOption("en");
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
