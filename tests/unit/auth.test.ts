import { it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), redirect: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/supabase/server", () => ({
  configured: () => true,
  supabase: async () => ({ auth: { getUser: mocks.getUser } }),
}));
import { requireUser } from "@/lib/data";
beforeEach(() => vi.clearAllMocks());
it("denies unauthenticated mutations with a useful session message", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  await expect(requireUser()).rejects.toThrow("session has expired");
  expect(mocks.redirect).not.toHaveBeenCalled();
});
it("redirects unauthenticated page requests", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  mocks.redirect.mockImplementation(() => {
    throw new Error("redirected");
  });
  await expect(requireUser(true)).rejects.toThrow("redirected");
  expect(mocks.redirect).toHaveBeenCalledWith("/login");
});
it("returns the verified user to authorized actions", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "synthetic-user" } } });
  expect((await requireUser()).user.id).toBe("synthetic-user");
});
