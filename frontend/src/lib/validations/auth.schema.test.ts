import { describe, it, expect } from "vitest";
import { loginSchema } from "@/lib/validations/auth.schema";

describe("Login Schema Validation", () => {
  it("accepts valid login data", () => {
    const result = loginSchema.safeParse({
      email: "user@example.com",
      password: "Password123",
    });

    expect(result.success).toBe(true);
  });

  it("rejects an empty email", () => {
    const result = loginSchema.safeParse({
      email: "",
      password: "Password123",
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        "Email is required"
      );
    }
  });

  it("rejects an invalid email address", () => {
    const result = loginSchema.safeParse({
      email: "invalid-email",
      password: "Password123",
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        "Enter a valid email address"
      );
    }
  });

  it("rejects an empty password", () => {
    const result = loginSchema.safeParse({
      email: "user@example.com",
      password: "",
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        "Password is required"
      );
    }
  });

  it("rejects empty login data", () => {
    const result = loginSchema.safeParse({
      email: "",
      password: "",
    });

    expect(result.success).toBe(false);
  });

  it("trims whitespace from the email address", () => {
    const result = loginSchema.safeParse({
      email: "  user@example.com  ",
      password: "Password123",
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.email).toBe("user@example.com");
    }
  });

  it("rejects missing required fields", () => {
    const result = loginSchema.safeParse({});

    expect(result.success).toBe(false);
  });

  it("rejects incorrect field types", () => {
    const result = loginSchema.safeParse({
      email: 12345,
      password: 12345,
    });

    expect(result.success).toBe(false);
  });
});