import { it, expect } from "vitest";
import { workspacePage } from "@/lib/workspace-navigation";
it("only recognizes existing workspace sections for local navigation", () => {
  expect(workspacePage("/")).toBe("dashboard");
  expect(workspacePage("/calendar")).toBe("calendar");
  expect(workspacePage("/reservations")).toBe("reservations");
  for (const path of [
    "/login",
    "/api/feeds/token",
    "/unknown",
    "https://example.com/calendar",
    "/calendar/another",
    "/toString",
  ])
    expect(workspacePage(path)).toBeUndefined();
});
