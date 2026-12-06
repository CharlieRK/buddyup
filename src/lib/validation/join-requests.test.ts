import { describe, expect, it } from "vitest";
import { createJoinRequestSchema, updateJoinRequestSchema } from "@/lib/validation/join-requests";

const TOO_LONG = "Use 200 characters or fewer.";

describe("createJoinRequestSchema", () => {
  it("accepts a request with a short message (US-07 AC1)", () => {
    expect(createJoinRequestSchema.parse({ message: "Can I join? I bring a ball." })).toEqual({
      message: "Can I join? I bring a ball.",
    });
  });

  it("accepts a request without a message (US-07 AC1)", () => {
    const result = createJoinRequestSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("accepts a message of exactly 200 characters (US-07 AC1)", () => {
    const message = "a".repeat(200);
    expect(createJoinRequestSchema.parse({ message }).message).toBe(message);
  });

  it("rejects a message of 201 characters with a clear error (US-07 AC1)", () => {
    const result = createJoinRequestSchema.safeParse({ message: "a".repeat(201) });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues[0]?.message).toBe(TOO_LONG);
    expect(result.error.issues[0]?.path).toEqual(["message"]);
  });

  it("trims the message before measuring and returning it (US-07 AC1)", () => {
    const padded = `  ${"a".repeat(200)}  `;
    expect(createJoinRequestSchema.parse({ message: padded }).message).toBe("a".repeat(200));
    expect(createJoinRequestSchema.parse({ message: "  hi  " }).message).toBe("hi");
  });

  it("treats an empty or whitespace-only message as no message (US-07 AC1)", () => {
    for (const message of ["", "   ", "\n\t "]) {
      const result = createJoinRequestSchema.safeParse({ message });
      expect(result.success).toBe(true);
      if (!result.success) continue;
      expect(result.data.message === undefined || result.data.message === "").toBe(true);
    }
  });

  it.each([123, null, true, ["hi"], { a: 1 }])(
    "rejects a non-string message %j (US-07 AC1)",
    (message) => {
      expect(createJoinRequestSchema.safeParse({ message }).success).toBe(false);
    },
  );

  it("strips unknown keys such as userId and status (security)", () => {
    const parsed = createJoinRequestSchema.parse({
      message: "hi",
      userId: "someone-else",
      status: "APPROVED",
      activityId: "other",
    });
    expect(parsed).toEqual({ message: "hi" });
    expect(parsed).not.toHaveProperty("userId");
    expect(parsed).not.toHaveProperty("status");
  });
});

describe("updateJoinRequestSchema", () => {
  it.each(["WITHDRAWN", "APPROVED", "DECLINED"] as const)("accepts status %s (US-07 AC4)", (status) => {
    expect(updateJoinRequestSchema.parse({ status })).toEqual({ status });
  });

  it.each(["PENDING", "bogus", "withdrawn", "", 1, null])(
    "rejects the status %j (US-07 AC4)",
    (status) => {
      expect(updateJoinRequestSchema.safeParse({ status }).success).toBe(false);
    },
  );

  it("rejects a missing status (US-07 AC4)", () => {
    expect(updateJoinRequestSchema.safeParse({}).success).toBe(false);
  });

  it("strips unknown keys (security)", () => {
    const parsed = updateJoinRequestSchema.parse({
      status: "WITHDRAWN",
      userId: "x",
      message: "y",
    });
    expect(parsed).toEqual({ status: "WITHDRAWN" });
  });
});
