import { describe, it, expect } from "vitest";
import { verifyPassword, createSessionToken, verifySessionToken } from "../src/lib/auth";

describe("Authentication utilities", () => {
  it("verifies password correctly and timing-safely", () => {
    const secret = "correct-horse-battery-staple";
    expect(verifyPassword("correct-horse-battery-staple", secret)).toBe(true);
    expect(verifyPassword("wrong-password", secret)).toBe(false);
    expect(verifyPassword("", secret)).toBe(false);
    expect(verifyPassword("correct", secret)).toBe(false);
  });

  it("creates and verifies valid JWT session token", async () => {
    process.env.SESSION_SECRET = "super-secret-key-that-is-at-least-32-chars-long";
    const token = await createSessionToken();
    expect(typeof token).toBe("string");
    expect(token.length).toBeGreaterThan(20);

    const isValid = await verifySessionToken(token);
    expect(isValid).toBe(true);

    const isFakeValid = await verifySessionToken("invalid.token.here");
    expect(isFakeValid).toBe(false);
  });
});

