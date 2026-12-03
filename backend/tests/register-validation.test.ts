import { describe, expect, it } from "vitest";
import {
  registerSchema,
  validateRegisterInput,
} from "../src/modules/auth/validations/register.validation";
const validInput = {
  name: "Test User",
  email: "test@example.com",
  password: "Secure-Test-Password-2026",
};
describe("Registration validation", () => {
  it("accepts valid registration input", () => {
    expect(registerSchema.safeParse(validInput).success).toBe(true);
  });
  it("normalizes email addresses", () => {
    const result = validateRegisterInput({
      ...validInput,
      email: "  TEST@EXAMPLE.COM  ",
    });
    expect(result.email).toBe("test@example.com");
  });
  it("trims the name", () => {
    const result = validateRegisterInput({
      ...validInput,
      name: "  Test User  ",
    });
    expect(result.name).toBe("Test User");
  });
  it("preserves password whitespace", () => {
    const password = "  Secure-Test-Password  ";
    expect(
      validateRegisterInput({
        ...validInput,
        password,
      }).password
    ).toBe(password);
  });
  it.each([
    "",
    "A",
    " ",
    "A".repeat(101),
  ])("rejects invalid name: %s", (name) => {
    expect(
      registerSchema.safeParse({
        ...validInput,
        name,
      }).success
    ).toBe(false);
  });
  it.each([
    "",
    "invalid-email",
    "user@",
    "@example.com",
  ])("rejects invalid email: %s", (email) => {
    expect(
      registerSchema.safeParse({
        ...validInput,
        email,
      }).success
    ).toBe(false);
  });
  it.each([
    "",
    "short",
    "A".repeat(14),
    "A".repeat(1025),
    "😀".repeat(257),
  ])("rejects invalid password length", (password) => {
    expect(
      registerSchema.safeParse({
        ...validInput,
        password,
      }).success
    ).toBe(false);
  });
  it.each([
    "isPlatformAdmin",
    "isActive",
    "role",
    "organizationId",
    "emailVerifiedAt",
    "passwordHash",
    "id",
  ])("rejects unauthorized field: %s", (field) => {
    expect(
      registerSchema.safeParse({
        ...validInput,
        [field]: true,
      }).success
    ).toBe(false);
  });
  it("rejects missing required fields", () => {
    expect(registerSchema.safeParse({}).success).toBe(false);
  });
  it("returns the expected validation error", () => {
    expect(() => validateRegisterInput({})).toThrow(
      "Invalid registration input"
    );
  });
});
