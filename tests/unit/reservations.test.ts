import { describe, it, expect } from "vitest";
import {
  overlaps,
  blocksAvailability,
  staySchema,
  todayInZone,
} from "@/lib/reservations/rules";
import { reservationSchema, propertySchema } from "@/lib/validation/schemas";
describe("reservation rules", () => {
  it("accepts valid dates and rejects reversed or impossible dates", () => {
    expect(
      staySchema.safeParse({ check_in: "2026-11-10", check_out: "2026-11-12" })
        .success,
    ).toBe(true);
    for (const [start, end] of [
      ["2026-11-12", "2026-11-10"],
      ["2026-11-10", "2026-11-10"],
      ["2026-02-30", "2026-03-02"],
    ])
      expect(
        staySchema.safeParse({ check_in: start, check_out: end }).success,
      ).toBe(false);
  });
  it("detects containment and permits adjacent stays", () => {
    const a = { start: "2026-11-10", end: "2026-11-13" };
    expect(overlaps(a, { start: "2026-11-12", end: "2026-11-15" })).toBe(true);
    expect(overlaps(a, { start: "2026-11-01", end: "2026-11-30" })).toBe(true);
    expect(overlaps(a, { start: "2026-11-13", end: "2026-11-14" })).toBe(false);
  });
  it("pending, confirmed, and external blocks hold inventory; cancellation releases it", () => {
    for (const status of ["pending", "confirmed", "external_block"])
      expect(blocksAvailability(status)).toBe(true);
    expect(blocksAvailability("cancelled")).toBe(false);
  });
  it("uses the property timezone for operational dates", () => {
    expect(
      todayInZone("America/New_York", new Date("2026-11-10T01:00:00Z")),
    ).toBe("2026-11-09");
  });
  it("validates a complete manual reservation", () => {
    expect(
      reservationSchema.parse({
        property_id: "00000000-0000-4000-8000-000000000001",
        unit_id: "00000000-0000-4000-8000-000000000002",
        guest_name: "Synthetic Guest",
        guest_email: "",
        guest_phone: "",
        check_in: "2026-11-10",
        check_out: "2026-11-12",
        status: "confirmed",
        total_price: "",
        currency: "EUR",
        notes: "",
      }).total_price,
    ).toBe("");
  });
  it("rejects unknown property timezones", () => {
    expect(
      propertySchema.safeParse({
        name: "Synthetic Inn",
        address: "",
        timezone: "Moon/Crater",
        currency: "EUR",
      }).success,
    ).toBe(false);
  });
});
