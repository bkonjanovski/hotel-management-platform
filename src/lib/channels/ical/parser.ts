import ICAL from "ical.js";
import { createHash } from "node:crypto";
import { dateOnly } from "@/lib/reservations/rules";
import type { CalendarEvent } from "../types";
function eventDate(time: ICAL.Time, timezone: string) {
  if (time.isDate || time.zone.tzid === "floating")
    return `${time.year}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}`;
  // Preserve local midnight for embedded VTIMEZONE, convert instants to property dates.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(time.toJSDate());
}
export function parseCalendar(
  content: string,
  timezone: string,
): CalendarEvent[] {
  if (
    !content.trim().startsWith("BEGIN:VCALENDAR") ||
    !content.trim().endsWith("END:VCALENDAR")
  )
    throw new Error("Incomplete calendar");
  const stack: string[] = [];
  for (const line of content.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
    if (line.startsWith("BEGIN:")) stack.push(line.slice(6));
    if (line.startsWith("END:") && stack.pop() !== line.slice(4))
      throw new Error("Malformed calendar structure");
  }
  if (stack.length) throw new Error("Incomplete calendar");
  const root = new ICAL.Component(ICAL.parse(content));
  if (
    root.name !== "vcalendar" ||
    root.getFirstPropertyValue("version") !== "2.0"
  )
    throw new Error("Invalid calendar");
  // No destructive reconciliation if any unsupported or malformed event is present.
  const components = root.getAllSubcomponents("vevent");
  if (components.length > 5000) throw new Error("Too many calendar events");
  const events = new Map<string, CalendarEvent>();
  for (const component of components) {
    if (
      ["rrule", "rdate", "exdate", "recurrence-id", "exrule"].some((p) =>
        component.hasProperty(p),
      )
    )
      throw new Error("Recurring events require explicit date expansion");
    const event = new ICAL.Event(component);
    if (
      !event.uid ||
      event.uid.length > 1024 ||
      !component.hasProperty("dtstart") ||
      !component.hasProperty("dtend")
    )
      throw new Error("Missing calendar event fields");
    for (const key of ["dtstart", "dtend"]) {
      const prop = component.getFirstProperty(key)!;
      const tzid = prop.getParameter("tzid");
      if (
        tzid &&
        !root
          .getAllSubcomponents("vtimezone")
          .some((c) => c.getFirstPropertyValue("tzid") === tzid)
      )
        throw new Error("Unresolved event timezone");
    }
    const start = dateOnly.parse(eventDate(event.startDate, timezone));
    const end = dateOnly.parse(eventDate(event.endDate, timezone));
    if (end <= start) throw new Error("Invalid calendar date range");
    const cancelled =
      String(component.getFirstPropertyValue("status")).toUpperCase() ===
      "CANCELLED";
    const hash = createHash("sha256")
      .update(JSON.stringify({ start, end, cancelled }))
      .digest("hex");
    const normalized = { uid: event.uid, start, end, cancelled, hash };
    const previous = events.get(event.uid);
    if (previous && previous.hash !== hash)
      throw new Error("Ambiguous duplicate calendar UID");
    events.set(event.uid, normalized);
  }
  return [...events.values()];
}
