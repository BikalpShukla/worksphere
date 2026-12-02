import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import argon2 from "argon2";

import {
  PASSWORD_HASH_CONFIG,
} from "../src/config/password.config";

import {
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
} from "../src/modules/auth/utils/password.util";

vi.mock("argon2", () => ({
  default: {
    argon2id: 2,
    hash: vi.fn(),
    verify: vi.fn(),
    needsRehash: vi.fn(),
  },
}));

describe("WorkSphere Password Error Handling Tests", () => {
  const password = "WorkSphere-Test@123";

  const storedHash = "$argon2id$mocked-test-hash";

  beforeEach(() => {
    vi.resetAllMocks();
  });

  // ==========================================
  // Password hashing error handling
  // ==========================================

  it("should pass the centralized configuration to Argon2", async () => {
    vi.mocked(argon2.hash).mockResolvedValue(
      storedHash as never
    );

    await expect(
      hashPassword(password)
    ).resolves.toBe(storedHash);

    expect(argon2.hash).toHaveBeenCalledExactlyOnceWith(
      password,
      PASSWORD_HASH_CONFIG
    );
  });

  it("should not call Argon2 for an invalid password", async () => {
    await expect(
      hashPassword("")
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_PASSWORD_INPUT",
    });

    expect(argon2.hash).not.toHaveBeenCalled();
  });

  it("should convert hashing failures into a safe AppError", async () => {
    vi.mocked(argon2.hash).mockRejectedValue(
      new Error("Internal Argon2 hashing failure")
    );

    await expect(
      hashPassword(password)
    ).rejects.toMatchObject({
      name: "AppError",
      message: "Password hashing failed",
      statusCode: 500,
      code: "PASSWORD_HASHING_FAILED",
    });
  });

  it("should not expose passwords in hashing errors", async () => {
    vi.mocked(argon2.hash).mockRejectedValue(
      new Error(`Hashing failed for ${password}`)
    );

    await expect(
      hashPassword(password)
    ).rejects.toThrow(/^Password hashing failed$/);
  });

  // ==========================================
  // Password verification error handling
  // ==========================================

  it("should pass the stored hash and password to Argon2", async () => {
    vi.mocked(argon2.verify).mockResolvedValue(true);

    await expect(
      verifyPassword(password, storedHash)
    ).resolves.toBe(true);

    expect(
      argon2.verify
    ).toHaveBeenCalledExactlyOnceWith(
      storedHash,
      password
    );
  });

  it("should return false when Argon2 reports a mismatch", async () => {
    vi.mocked(argon2.verify).mockResolvedValue(false);

    await expect(
      verifyPassword(password, storedHash)
    ).resolves.toBe(false);
  });

  it("should not call Argon2 for an invalid verification password", async () => {
    await expect(
      verifyPassword("", storedHash)
    ).resolves.toBe(false);

    expect(argon2.verify).not.toHaveBeenCalled();
  });

  it("should not call Argon2 for an unsupported hash", async () => {
    await expect(
      verifyPassword(password, "invalid-hash")
    ).resolves.toBe(false);

    expect(argon2.verify).not.toHaveBeenCalled();
  });

  it("should convert verification failures into a safe AppError", async () => {
    vi.mocked(argon2.verify).mockRejectedValue(
      new Error("Internal verification failure")
    );

    await expect(
      verifyPassword(password, storedHash)
    ).rejects.toMatchObject({
      name: "AppError",
      message: "Password verification failed",
      statusCode: 500,
      code: "PASSWORD_VERIFICATION_FAILED",
    });
  });

  it("should not expose credentials in verification errors", async () => {
    vi.mocked(argon2.verify).mockRejectedValue(
      new Error(
        `Verification failed: ${password} ${storedHash}`
      )
    );

    await expect(
      verifyPassword(password, storedHash)
    ).rejects.toThrow(
      /^Password verification failed$/
    );
  });

  // ==========================================
  // Password rehash error handling
  // ==========================================

  it("should pass centralized configuration to rehash detection", () => {
    vi.mocked(argon2.needsRehash).mockReturnValue(
      false
    );

    expect(
      needsPasswordRehash(storedHash)
    ).toBe(false);

    expect(
      argon2.needsRehash
    ).toHaveBeenCalledExactlyOnceWith(
      storedHash,
      PASSWORD_HASH_CONFIG
    );
  });

  it("should return true when Argon2 requires rehashing", () => {
    vi.mocked(argon2.needsRehash).mockReturnValue(
      true
    );

    expect(
      needsPasswordRehash(storedHash)
    ).toBe(true);
  });

  it("should not call Argon2 for unsupported rehash input", () => {
    expect(() =>
      needsPasswordRehash("invalid-hash")
    ).toThrow("Invalid stored password hash");

    expect(argon2.needsRehash).not.toHaveBeenCalled();
  });

  it("should convert rehash detection failures into a safe AppError", () => {
    vi.mocked(argon2.needsRehash).mockImplementation(
      () => {
        throw new Error("Internal rehash failure");
      }
    );

    expect(() =>
      needsPasswordRehash(storedHash)
    ).toThrow(
      expect.objectContaining({
        name: "AppError",
        message: "Password rehash detection failed",
        statusCode: 500,
        code: "PASSWORD_REHASH_CHECK_FAILED",
      })
    );
  });

  it("should not expose stored hashes in rehash errors", () => {
    vi.mocked(argon2.needsRehash).mockImplementation(
      () => {
        throw new Error(
          `Rehash detection failed for ${storedHash}`
        );
      }
    );

    expect(() =>
      needsPasswordRehash(storedHash)
    ).toThrow(
      /^Password rehash detection failed$/
    );
  });
});