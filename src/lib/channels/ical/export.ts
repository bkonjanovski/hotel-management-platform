export function exportCalendar(
  unitId: string,
  stays: { id: string; start: string; end: string }[],
  now = new Date(),
) {
  const compact = (value: string) => value.replaceAll("-", "");
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Staydesk//Availability//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...stays.flatMap((s) => [
      "BEGIN:VEVENT",
      `UID:${s.id}@${unitId}.staydesk`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(s.start)}`,
      `DTEND;VALUE=DATE:${compact(s.end)}`,
      "SUMMARY:Unavailable",
      "TRANSP:OPAQUE",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
