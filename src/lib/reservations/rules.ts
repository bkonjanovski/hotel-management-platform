import { z } from "zod";
export const dateOnly = z.iso.date();
export const staySchema = z
  .object({ check_in: dateOnly, check_out: dateOnly })
  .refine((v) => v.check_out > v.check_in, {
    message: "Check-out must be after check-in",
    path: ["check_out"],
  });
export function overlaps(
  a: { start: string; end: string },
  b: { start: string; end: string },
) {
  return a.start < b.end && a.end > b.start;
}
export function blocksAvailability(status: string) {
  return ["confirmed", "pending", "external_block"].includes(status);
}
export function todayInZone(timezone: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
