import { describe, expect, it } from "vitest";
import {
  requestVerificationSchema,
  verificationTokenSchema,
  completeVerificationSchema,
} from "./email-verification.schema";
const validCredentials = {
  name: "Example User",
  password: "Secure-Password-2026",
  confirmPassword: "Secure-Password-2026",
};
describe("Email verification request schema", () => {
  it("accepts a valid email address", () => {
    expect(
      requestVerificationSchema.safeParse({
        email: "user@example.com",
      }).success
    ).toBe(true);
  });
  it("normalizes email addresses", () => {
    expect(
      requestVerificationSchema.parse({
        email: " USER@EXAMPLE.COM ",
      }).email
    ).toBe("user@example.com");
  });
  it.each([
    "",
    "invalid",
    "user@",
    "@example.com",
  ])("rejects invalid email %s", (email) => {
    expect(
      requestVerificationSchema.safeParse({
        email,
      }).success
    ).toBe(false);
  });
  it("rejects oversized email addresses", () => {
    expect(
      requestVerificationSchema.safeParse({
        email: `${"a".repeat(250)}@example.com`,
      }).success
    ).toBe(false);
  });
});
describe("Verification token schema", () => {
  it("accepts a valid hexadecimal token", () => {
    expect(
      verificationTokenSchema.safeParse(
        "a".repeat(64)
      ).success
    ).toBe(true);
  });
  it.each([
    "",
    "a".repeat(63),
    "a".repeat(65),
    "g".repeat(64),
    "A".repeat(64),
  ])("rejects invalid tokens", (token) => {
    expect(
      verificationTokenSchema.safeParse(token).success
    ).toBe(false);
  });
});
describe("Complete verification schema", () => {
  it("accepts valid account details", () => {
    expect(
      completeVerificationSchema.safeParse(
        validCredentials
      ).success
    ).toBe(true);
  });
  it("trims the account name", () => {
    expect(
      completeVerificationSchema.parse({
        ...validCredentials,
        name: " Example User ",
      }).name
    ).toBe("Example User");
  });
  it("rejects an empty name", () => {
    expect(
      completeVerificationSchema.safeParse({
        ...validCredentials,
        name: "",
      }).success
    ).toBe(false);
  });
  it("rejects an oversized name", () => {
    expect(
      completeVerificationSchema.safeParse({
        ...validCredentials,
        name: "a".repeat(101),
      }).success
    ).toBe(false);
  });
  it("rejects short passwords", () => {
    expect(
      completeVerificationSchema.safeParse({
        ...validCredentials,
        password: "a".repeat(14),
        confirmPassword: "a".repeat(14),
      }).success
    ).toBe(false);
  });
  it("accepts a 15-character password", () => {
    expect(
      completeVerificationSchema.safeParse({
        ...validCredentials,
        password: "a".repeat(15),
        confirmPassword: "a".repeat(15),
      }).success
    ).toBe(true);
  });
  it("rejects oversized passwords", () => {
    expect(
      completeVerificationSchema.safeParse({
        ...validCredentials,
        password: "a".repeat(1025),
        confirmPassword: "a".repeat(1025),
      }).success
    ).toBe(false);
  });
  it("rejects oversized Unicode passwords", () => {
    const password = "😀".repeat(257);
    expect(
      completeVerificationSchema.safeParse({
        ...validCredentials,
        password,
        confirmPassword: password,
      }).success
    ).toBe(false);
  });
  it("rejects mismatched passwords", () => {
    expect(
      completeVerificationSchema.safeParse({
        ...validCredentials,
        confirmPassword: "Different-Password",
      }).success
    ).toBe(false);
  });
  it("requires password confirmation", () => {
    expect(
      completeVerificationSchema.safeParse({
        ...validCredentials,
        confirmPassword: "",
      }).success
    ).toBe(false);
  });
});
