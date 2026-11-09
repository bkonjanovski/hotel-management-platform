import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseCalendar } from "@/lib/channels/ical/parser";
import { exportCalendar } from "@/lib/channels/ical/export";
import {
  publicAddress,
  validateCalendarUrl,
} from "@/lib/channels/ical/safe-fetch";
const fixture = readFileSync("tests/fixtures/calendar.ics", "utf8");
const wrap = (events: string) =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events}\r\nEND:VCALENDAR`;
const event = (extra = "", start = "20261110", end = "20261113") =>
  `BEGIN:VEVENT\r\nUID:synthetic-1\r\nDTSTART;VALUE=DATE:${start}\r\nDTEND;VALUE=DATE:${end}\r\n${extra}\r\nEND:VEVENT\r\n`;
describe("iCalendar normalization", () => {
  it("imports exclusive date ranges without invented guest details", () => {
    const result = parseCalendar(fixture, "Europe/Skopje");
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      uid: "synthetic-1",
      start: "2026-11-10",
      end: "2026-11-13",
      cancelled: false,
    });
    expect(result[0]).not.toHaveProperty("guest_name");
  });
  it("is deterministic for repeated synchronization", () =>
    expect(parseCalendar(fixture, "UTC")).toEqual(
      parseCalendar(fixture, "UTC"),
    ));
  it("deduplicates identical UIDs and rejects conflicting duplicates", () => {
    expect(parseCalendar(wrap(event() + event()), "UTC")).toHaveLength(1);
    expect(() =>
      parseCalendar(wrap(event() + event("", "20261111", "20261114")), "UTC"),
    ).toThrow("duplicate");
  });
  it("hashes changed dates and cancellation state", () => {
    const a = parseCalendar(wrap(event()), "UTC")[0];
    const b = parseCalendar(wrap(event("", "20261111", "20261114")), "UTC")[0];
    const c = parseCalendar(wrap(event("STATUS:CANCELLED")), "UTC")[0];
    expect(a.hash).not.toBe(b.hash);
    expect(a.hash).not.toBe(c.hash);
    expect(c.cancelled).toBe(true);
  });
  it("rejects incomplete or malformed feeds before reconciliation", () => {
    for (const content of [
      fixture.replace("END:VCALENDAR", ""),
      "<html>denied</html>",
      wrap(event().replace("UID:synthetic-1", "")),
      wrap(event("", "20261114", "20261111")),
      wrap(event("RRULE:FREQ=DAILY")),
    ])
      expect(() => parseCalendar(content, "UTC")).toThrow();
  });
  it("supports a valid empty calendar", () =>
    expect(parseCalendar(wrap(""), "UTC")).toEqual([]));
  it("converts UTC instants into property dates", () => {
    const content = wrap(
      "BEGIN:VEVENT\r\nUID:tz\r\nDTSTART:20261110T230000Z\r\nDTEND:20261112T230000Z\r\nEND:VEVENT",
    );
    expect(parseCalendar(content, "Europe/Skopje")[0]).toMatchObject({
      start: "2026-11-11",
      end: "2026-11-13",
    });
  });
  it("rejects unresolved timezone identifiers", () =>
    expect(() =>
      parseCalendar(
        wrap(
          "BEGIN:VEVENT\r\nUID:tz\r\nDTSTART;TZID=Mars/City:20261110T000000\r\nDTEND;TZID=Mars/City:20261112T000000\r\nEND:VEVENT",
        ),
        "UTC",
      ),
    ).toThrow("timezone"));
  it("exports availability without guest information and round trips dates", () => {
    const content = exportCalendar(
      "unit",
      [{ id: "synthetic", start: "2026-11-10", end: "2026-11-13" }],
      new Date("2026-11-09T10:00:00Z"),
    );
    expect(content).toContain("SUMMARY:Unavailable");
    expect(content).not.toMatch(/EMAIL|PHONE|Synthetic Guest/);
    expect(parseCalendar(content, "UTC")[0]).toMatchObject({
      start: "2026-11-10",
      end: "2026-11-13",
    });
  });
});
describe("calendar URL security", () => {
  it.each([
    "http://example.com/feed",
    "https://localhost/feed",
    "https://127.0.0.1/feed",
    "https://10.0.0.1/feed",
    "https://169.254.169.254/feed",
    "https://[::1]/feed",
    "https://[::ffff:127.0.0.1]/feed",
    "https://user:pass@example.com/feed",
    "https://example.com:8443/feed",
    "file:///etc/passwd",
    "https://calendar.local/feed",
  ])("rejects unsafe URL %s", (url) =>
    expect(() => validateCalendarUrl(url)).toThrow(),
  );
  it("accepts HTTPS public URLs without removing query credentials", () =>
    expect(
      validateCalendarUrl(
        "https://www.airbnb.com/calendar/ical/123.ics?s=secret",
      ).search,
    ).toBe("?s=secret"));
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "192.168.0.1",
    "172.16.0.1",
    "169.254.169.254",
    "0.0.0.0",
    "::1",
    "::ffff:10.0.0.1",
    "fc00::1",
    "fe80::1",
  ])("rejects private/reserved address %s", (ip) =>
    expect(publicAddress(ip)).toBe(false),
  );
  it("accepts public addresses", () => {
    expect(publicAddress("8.8.8.8")).toBe(true);
    expect(publicAddress("2606:4700:4700::1111")).toBe(true);
  });
});
