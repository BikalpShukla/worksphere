import { describe, expect, it } from "vitest";
import {
  extractVerificationToken,
} from "./email-verification-token";
const token = "a".repeat(64);
describe("Verification token extraction", () => {
  it("extracts a token from a URL fragment", () => {
    expect(
      extractVerificationToken(`#token=${token}`)
    ).toBe(token);
  });
  it("accepts a fragment without the hash prefix", () => {
    expect(
      extractVerificationToken(`token=${token}`)
    ).toBe(token);
  });
  it("rejects an empty fragment", () => {
    expect(
      extractVerificationToken("")
    ).toBeNull();
  });
  it("rejects a missing token", () => {
    expect(
      extractVerificationToken("#other=value")
    ).toBeNull();
  });
  it("rejects a malformed token", () => {
    expect(
      extractVerificationToken("#token=invalid")
    ).toBeNull();
  });
  it("rejects duplicate token parameters", () => {
    expect(
      extractVerificationToken(
        `#token=${token}&token=${token}`
      )
    ).toBeNull();
  });
  it("rejects an empty token parameter", () => {
    expect(
      extractVerificationToken("#token=")
    ).toBeNull();
  });
});
