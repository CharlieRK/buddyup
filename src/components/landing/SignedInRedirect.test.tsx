import { beforeEach, describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { SignedInRedirect } from "@/components/landing/SignedInRedirect";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: vi.fn() }));
// connection() only works inside a real request.
vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));

describe("SignedInRedirect", () => {
  beforeEach(() => {
    vi.mocked(redirect).mockClear();
  });

  it("sends a signed-in visitor to /explore (#54 AC3)", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", name: "Ana", email: "ana@northeastern.edu", role: "USER" });
    await expect(SignedInRedirect()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/explore");
  });

  it("leaves a signed-out visitor on the landing page (#54 AC3)", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    await expect(SignedInRedirect()).resolves.toBeNull();
    expect(redirect).not.toHaveBeenCalled();
  });
});
