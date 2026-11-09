import { z } from "zod";
import { dateOnly } from "@/lib/reservations/rules";
export const idSchema = z.uuid();
export const propertySchema = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(500),
  timezone: z.string().refine((v) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: v });
      return true;
    } catch {
      return false;
    }
  }, "Use an IANA timezone, such as Europe/Skopje"),
  currency: z.string().regex(/^[A-Z]{3}$/),
});
export const unitSchema = z.object({
  property_id: idSchema,
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000),
  capacity: z.coerce.number().int().min(1).max(100),
  active: z.boolean(),
});
export const reservationSchema = z
  .object({
    property_id: idSchema,
    unit_id: idSchema,
    guest_name: z.string().trim().min(1).max(160),
    guest_email: z.union([z.email(), z.literal("")]),
    guest_phone: z.string().max(50),
    check_in: dateOnly,
    check_out: dateOnly,
    status: z.enum(["pending", "confirmed", "cancelled"]),
    total_price: z.union([
      z.literal(""),
      z.coerce.number().min(0).max(9999999999),
    ]),
    currency: z.string().regex(/^[A-Z]{3}$/),
    notes: z.string().max(3000),
  })
  .refine((v) => v.check_out > v.check_in, {
    message: "Check-out must be after check-in",
    path: ["check_out"],
  });
export const blockSchema = z
  .object({
    property_id: idSchema,
    unit_id: idSchema,
    start_date: dateOnly,
    end_date: dateOnly,
    reason: z.string().max(500),
  })
  .refine((v) => v.end_date > v.start_date, {
    message: "End date must be after start date",
  });
export const connectionSchema = z.object({
  property_id: idSchema,
  unit_id: idSchema,
  channel: z.enum(["airbnb", "booking_com"]),
  external_listing_id: z.string().trim().min(1).max(200),
  calendar_import_url: z.url().max(2048),
});
