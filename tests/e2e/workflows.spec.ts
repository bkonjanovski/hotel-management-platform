import { test, expect } from "@playwright/test";
test("authenticated property, unit, reservation, and connection workflow", async ({
  page,
}) => {
  test.setTimeout(120000);
  test.skip(
    !process.env.E2E_EMAIL || !process.env.E2E_PASSWORD,
    "Requires a dedicated authenticated Supabase test account",
  );
  const suffix = Date.now().toString(36);
  const property = `Synthetic property ${suffix}`;
  const unit = `Synthetic unit ${suffix}`;
  await page.goto("/login");
  await page.getByLabel("Email address").fill(process.env.E2E_EMAIL!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your property, at a glance." }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Properties & units", exact: true })
    .click();
  await page.getByRole("button", { name: "Add property", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Property name").fill(property);
  await dialog
    .getByRole("combobox", { name: "Currency", exact: true })
    .selectOption("MKD");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).not.toBeVisible();
  const panel = page.locator(".property-panel").filter({
    has: page.getByRole("heading", { name: property, exact: true }),
  });
  await panel.getByRole("button", { name: "Add a rental unit" }).click();
  await dialog.getByLabel("Unit name").fill(unit);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: "New reservation", exact: true })
    .click();
  await dialog
    .getByRole("combobox", { name: "Property", exact: true })
    .selectOption({ label: property });
  await dialog
    .getByRole("combobox", { name: "Physical unit", exact: true })
    .selectOption({ label: unit });
  await dialog.getByLabel("Guest name").fill("Synthetic Guest");
  await dialog.getByLabel("Check-in", { exact: true }).fill("2027-06-10");
  await dialog.getByLabel("Check-out", { exact: true }).fill("2027-06-13");
  await expect(
    dialog.getByRole("combobox", { name: "Currency", exact: true }),
  ).toHaveValue("MKD");
  await dialog.getByLabel("Total price (optional)").fill("1250.50");
  await page
    .getByRole("combobox", { name: "Language / Јазик" })
    .selectOption("mk");
  await expect(
    dialog.getByRole("heading", { name: "Податоци за резервацијата" }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Име на гостинот")).toHaveValue(
    "Synthetic Guest",
  );
  await expect(
    dialog.getByRole("combobox", { name: "Валута", exact: true }),
  ).toHaveValue("MKD");
  await dialog.getByRole("button", { name: "Зачувај ги измените" }).click();
  await expect(dialog).not.toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Календар на резервации", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Language / Јазик" })
    .selectOption("en");
  await page
    .getByRole("link", { name: "Reservation calendar", exact: true })
    .click();
  await expect(
    page.locator(".calendar-unit-label").filter({ hasText: unit }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Reservations", exact: true }).click();
  await page.getByRole("textbox", { name: "Search reservations" }).fill(unit);
  await expect(
    page.getByRole("button", { name: "Synthetic Guest", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: /^Channel connections/ }).click();
  await page
    .getByRole("button", { name: "Connect a calendar", exact: true })
    .click();
  await dialog
    .getByRole("combobox", { name: "Property", exact: true })
    .selectOption({ label: property });
  await dialog
    .getByRole("combobox", { name: "Physical unit", exact: true })
    .selectOption({ label: unit });
  await dialog.getByLabel("Listing reference").fill(`fixture-${suffix}`);
  await dialog
    .getByLabel("Calendar export URL")
    .fill(
      process.env.E2E_CALENDAR_URL ||
        "https://example.com/synthetic-calendar.ics",
    );
  await dialog
    .getByRole("button", { name: "Connect calendar", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  if (process.env.E2E_CALENDAR_URL) {
    const card = page.locator(".connection-card").filter({ hasText: unit });
    await card.getByRole("button", { name: "Sync now" }).click();
    await expect(card.getByText("Success", { exact: true })).toBeVisible({
      timeout: 30000,
    });
    await expect(card.getByRole("status")).toContainText(
      "Calendar synchronized.",
    );
    await card.getByRole("button", { name: "Sync now" }).click();
    await expect(card.getByRole("button", { name: "Working…" })).toBeVisible();
    await expect(card.getByRole("button", { name: "Sync now" })).toBeEnabled({
      timeout: 30000,
    });
    await expect(card.getByRole("status")).toContainText(
      "Calendar synchronized.",
    );
  }
});
