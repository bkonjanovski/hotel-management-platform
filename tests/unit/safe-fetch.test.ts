import { describe, it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  fetch: vi.fn(),
  close: vi.fn(),
}));
vi.mock("node:dns/promises", () => ({ lookup: mocks.lookup }));
vi.mock("undici", () => ({
  fetch: mocks.fetch,
  Agent: class {
    close = mocks.close;
  },
}));
import { fetchCalendar } from "@/lib/channels/ical/safe-fetch";
function response(
  status = 200,
  body = "BEGIN:VCALENDAR",
  headers: Record<string, string> = {},
) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers(headers),
    body: new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(body));
        c.close();
      },
    }),
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.lookup.mockResolvedValue([{ address: "8.8.8.8", family: 4 }]);
});
describe("safe calendar fetch", () => {
  it("rejects private DNS answers before making a connection", async () => {
    mocks.lookup.mockResolvedValue([{ address: "127.0.0.1", family: 4 }]);
    await expect(
      fetchCalendar("https://calendar.example.com/feed"),
    ).rejects.toThrow("not public");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("rejects mixed public and private DNS answers", async () => {
    mocks.lookup.mockResolvedValue([
      { address: "8.8.8.8", family: 4 },
      { address: "10.0.0.1", family: 4 },
    ]);
    await expect(
      fetchCalendar("https://calendar.example.com/feed"),
    ).rejects.toThrow("not public");
  });
  it("validates redirects and refuses internal destinations", async () => {
    mocks.fetch.mockResolvedValue(
      response(302, "", { location: "https://127.0.0.1/private" }),
    );
    await expect(
      fetchCalendar("https://calendar.example.com/feed"),
    ).rejects.toThrow("not public");
    expect(mocks.close).toHaveBeenCalled();
  });
  it("limits redirects", async () => {
    mocks.fetch.mockImplementation(() =>
      Promise.resolve(response(302, "", { location: "/other" })),
    );
    await expect(
      fetchCalendar("https://calendar.example.com/feed"),
    ).rejects.toThrow("redirect");
    expect(mocks.fetch).toHaveBeenCalledTimes(4);
  });
  it("rejects partial responses", async () => {
    mocks.fetch.mockResolvedValue(response(206));
    await expect(
      fetchCalendar("https://calendar.example.com/feed"),
    ).rejects.toThrow("failed");
  });
  it("rejects advertised oversized responses", async () => {
    mocks.fetch.mockResolvedValue(
      response(200, "", { "content-length": "2000001" }),
    );
    await expect(
      fetchCalendar("https://calendar.example.com/feed"),
    ).rejects.toThrow("too large");
  });
  it("enforces streamed response size even without content-length", async () => {
    mocks.fetch.mockResolvedValue(response(200, "x".repeat(2000001)));
    await expect(
      fetchCalendar("https://calendar.example.com/feed"),
    ).rejects.toThrow("too large");
  });
  it("returns successful complete bodies", async () => {
    mocks.fetch.mockResolvedValue(response(200, "synthetic content"));
    expect(await fetchCalendar("https://calendar.example.com/feed")).toBe(
      "synthetic content",
    );
    expect(mocks.close).toHaveBeenCalled();
  });
});
