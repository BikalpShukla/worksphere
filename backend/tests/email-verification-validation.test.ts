import {
  describe,
  expect,
  it,
} from "vitest";
import {
  validateRequestEmailVerification,
  validateVerifyEmail,
} from "../src/modules/auth/validations/email-verification.validation";
const validInput = {
  token: "a".repeat(64),
  name: "Test User",
  password: "Secure-Test-Password-2026",
};
describe("Email verification validation", () => {
  it("accepts a valid email", () => {
    expect(
      validateRequestEmailVerification({
        email: "test@example.com",
      })
    ).toEqual({
      email: "test@example.com",
    });
  });
  it("normalizes email addresses", () => {
    expect(
      validateRequestEmailVerification({
        email: " TEST@EXAMPLE.COM ",
      })
    ).toEqual({
      email: "test@example.com",
    });
  });
  it("rejects invalid email addresses", () => {
    expect(() =>
      validateRequestEmailVerification({
        email: "invalid-email",
      })
    ).toThrow();
  });
  it("rejects unexpected request properties", () => {
    expect(() =>
      validateRequestEmailVerification({
        email: "test@example.com",
        isPlatformAdmin: true,
      })
    ).toThrow();
  });
  it("accepts valid verification credentials", () => {
    expect(
      validateVerifyEmail(validInput)
    ).toEqual(validInput);
  });
  it.each([
    "",
    "a".repeat(63),
    "a".repeat(65),
    "g".repeat(64),
  ])("rejects malformed verification tokens", (token) => {
    expect(() =>
      validateVerifyEmail({
        ...validInput,
        token,
      })
    ).toThrow();
  });
  it("rejects a short password", () => {
    expect(() =>
      validateVerifyEmail({
        ...validInput,
        password: "short",
      })
    ).toThrow();
  });
  it("rejects an empty name", () => {
    expect(() =>
      validateVerifyEmail({
        ...validInput,
        name: "",
      })
    ).toThrow();
  });
  it("rejects platform administrator injection", () => {
    expect(() =>
      validateVerifyEmail({
        ...validInput,
        isPlatformAdmin: true,
      })
    ).toThrow();
  });
  it("rejects an injected email address", () => {
    expect(() =>
      validateVerifyEmail({
        ...validInput,
        email: "another@example.com",
      })
    ).toThrow();
  });
});
