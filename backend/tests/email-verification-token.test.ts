import {
  describe,
  expect,
  it,
} from "vitest";
import {
  EMAIL_VERIFICATION_TTL_MS,
  generateEmailVerificationToken,
  hashEmailVerificationToken,
} from "../src/modules/auth/utils/email-verification-token.util";
describe("Email verification token utility", () => {
  it("generates a 64-character hexadecimal token", () => {
    const result = generateEmailVerificationToken();
    expect(result.token).toMatch(/^[a-f0-9]{64}$/);
  });
  it("generates a SHA-256 token hash", () => {
    const result = generateEmailVerificationToken();
    expect(result.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });
  it("does not use the raw token as its stored hash", () => {
    const result = generateEmailVerificationToken();
    expect(result.tokenHash).not.toBe(result.token);
  });
  it("generates the same hash for the same token", () => {
    const result = generateEmailVerificationToken();
    expect(
      hashEmailVerificationToken(result.token)
    ).toBe(result.tokenHash);
  });
  it("generates different tokens for separate requests", () => {
    const first = generateEmailVerificationToken();
    const second = generateEmailVerificationToken();
    expect(first.token).not.toBe(second.token);
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });
  it("uses a thirty-minute expiration period", () => {
    expect(EMAIL_VERIFICATION_TTL_MS).toBe(
      30 * 60 * 1000
    );
  });
  it("calculates expiry from the supplied time", () => {
    const now = new Date("2026-01-01T10:00:00.000Z");
    const result =
      generateEmailVerificationToken(now);
    expect(result.expiresAt.toISOString()).toBe(
      "2026-01-01T10:30:00.000Z"
    );
  });
});
