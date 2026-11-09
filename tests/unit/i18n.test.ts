import { describe, it, expect } from "vitest";
import { translate, statusLabels } from "@/lib/i18n/messages";
import { propertySchema, reservationSchema } from "@/lib/validation/schemas";
describe("Macedonian localization and currencies", () => {
  it("translates interface and status text and preserves unknown user text", () => {
    expect(translate("mk", "Reservations")).toBe("Резервации");
    expect(translate("en", "Reservations")).toBe("Reservations");
    expect(translate("mk", statusLabels.confirmed)).toBe("Потврдено");
    expect(translate("mk", "Airbnb")).toBe("Airbnb");
  });
  it("translates multiline validation messages", () =>
    expect(
      translate(
        "mk",
        "Check-out must be after check-in\nInvalid email address",
      ),
    ).toBe(
      "Одјавувањето мора да биде по пријавувањето\nНевалидна адреса за е-пошта",
    ));
  it.each(["EUR", "MKD"])(
    "accepts %s for properties and reservations without changing prices",
    (currency) => {
      expect(
        propertySchema.parse({
          name: "Synthetic",
          address: "",
          timezone: "Europe/Skopje",
          currency,
        }).currency,
      ).toBe(currency);
      const reservation = reservationSchema.parse({
        property_id: "00000000-0000-4000-8000-000000000001",
        unit_id: "00000000-0000-4000-8000-000000000002",
        guest_name: "Synthetic",
        guest_email: "",
        guest_phone: "",
        check_in: "2027-01-01",
        check_out: "2027-01-03",
        status: "confirmed",
        total_price: "1250.50",
        currency,
        notes: "",
      });
      expect(reservation.currency).toBe(currency);
      expect(reservation.total_price).toBe(1250.5);
    },
  );
});
