import {
  describe,
  it,
  expect,
  beforeAll,
} from "vitest";

import argon2 from "argon2";

import {
  PASSWORD_HASH_CONFIG,
} from "../src/config/password.config";

import {
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
  MAX_PASSWORD_BYTES,
} from "../src/modules/auth/utils/password.util";

describe("WorkSphere Password Security Tests", () => {
  const password = "WorkSphere-Test@123";

  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await hashPassword(password);
  });

  // ==========================================
  // Password security configuration
  // ==========================================

  describe("Password hashing configuration", () => {
    it("should use Argon2id", () => {
      expect(PASSWORD_HASH_CONFIG.type).toBe(
        argon2.argon2id
      );
    });

    it("should use the expected Argon2 version", () => {
      expect(PASSWORD_HASH_CONFIG.version).toBe(19);
    });

    it("should use the expected memory cost", () => {
      expect(PASSWORD_HASH_CONFIG.memoryCost).toBe(
        19456
      );
    });

    it("should use the expected time cost", () => {
      expect(PASSWORD_HASH_CONFIG.timeCost).toBe(2);
    });

    it("should use the expected parallelism", () => {
      expect(PASSWORD_HASH_CONFIG.parallelism).toBe(1);
    });

    it("should generate a 32-byte hash", () => {
      expect(PASSWORD_HASH_CONFIG.hashLength).toBe(32);
    });

    it("should freeze the password configuration", () => {
      expect(
        Object.isFrozen(PASSWORD_HASH_CONFIG)
      ).toBe(true);
    });

    it("should limit password input to 1024 bytes", () => {
      expect(MAX_PASSWORD_BYTES).toBe(1024);
    });
  });

  // ==========================================
  // Password hashing
  // ==========================================

  describe("hashPassword", () => {
    it("should generate an encoded Argon2id hash", () => {
      expect(passwordHash).toMatch(/^\$argon2id\$/);
    });

    it("should encode the expected hashing parameters", () => {
      expect(passwordHash).toMatch(
        /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/
      );
    });

    it("should not return the plaintext password", () => {
      expect(passwordHash).not.toBe(password);
      expect(passwordHash).not.toContain(password);
    });

    it("should generate unique hashes for the same password", async () => {
      const secondHash = await hashPassword(password);

      expect(secondHash).not.toBe(passwordHash);

      expect(
        await verifyPassword(password, secondHash)
      ).toBe(true);
    });

    it("should generate a 32-byte encoded hash output", () => {
      const encodedHash = passwordHash.split("$")[5];

      expect(encodedHash).toBeDefined();

      expect(
        Buffer.from(encodedHash!, "base64").length
      ).toBe(32);
    });

    it("should reject an empty password", async () => {
      await expect(
        hashPassword("")
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "INVALID_PASSWORD_INPUT",
      });
    });

    it("should reject an oversized ASCII password", async () => {
      await expect(
        hashPassword("a".repeat(1025))
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "INVALID_PASSWORD_INPUT",
      });
    });

    it("should accept the maximum ASCII password size", async () => {
      const input = "a".repeat(1024);

      const hash = await hashPassword(input);

      expect(
        await verifyPassword(input, hash)
      ).toBe(true);
    });

    it("should reject an oversized UTF-8 password", async () => {
      const input = "é".repeat(513);

      expect(Buffer.byteLength(input, "utf8")).toBe(
        1026
      );

      await expect(
        hashPassword(input)
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "INVALID_PASSWORD_INPUT",
      });
    });

    it("should accept the maximum UTF-8 password size", async () => {
      const input = "é".repeat(512);

      expect(Buffer.byteLength(input, "utf8")).toBe(
        1024
      );

      const hash = await hashPassword(input);

      expect(
        await verifyPassword(input, hash)
      ).toBe(true);
    });

    it.each([
      undefined,
      null,
      123456,
      {},
      [],
    ])(
      "should reject non-string password input case %#",
      async (input) => {
        await expect(
          hashPassword(input as unknown as string)
        ).rejects.toMatchObject({
          statusCode: 400,
          code: "INVALID_PASSWORD_INPUT",
        });
      }
    );
  });

  // ==========================================
  // Password verification
  // ==========================================

  describe("verifyPassword", () => {
    it("should verify the correct password", async () => {
      expect(
        await verifyPassword(password, passwordHash)
      ).toBe(true);
    });

    it("should reject an incorrect password", async () => {
      expect(
        await verifyPassword(
          "incorrect-password",
          passwordHash
        )
      ).toBe(false);
    });

    it("should preserve password case sensitivity", async () => {
      expect(
        await verifyPassword(
          password.toLowerCase(),
          passwordHash
        )
      ).toBe(false);
    });

    it("should preserve leading and trailing spaces", async () => {
      const input = "  WorkSphere-Test@123  ";

      const hash = await hashPassword(input);

      expect(
        await verifyPassword(input, hash)
      ).toBe(true);

      expect(
        await verifyPassword(input.trim(), hash)
      ).toBe(false);
    });

    it("should support Unicode passwords", async () => {
      const input = "WorkSphere-नमस्ते-🔐";

      const hash = await hashPassword(input);

      expect(
        await verifyPassword(input, hash)
      ).toBe(true);
    });

    it("should reject an empty password", async () => {
      expect(
        await verifyPassword("", passwordHash)
      ).toBe(false);
    });

    it("should reject an oversized password", async () => {
      expect(
        await verifyPassword(
          "a".repeat(1025),
          passwordHash
        )
      ).toBe(false);
    });

    it.each([
      undefined,
      null,
      123456,
      {},
      [],
    ])(
      "should reject non-string verification input case %#",
      async (input) => {
        expect(
          await verifyPassword(
            input as unknown as string,
            passwordHash
          )
        ).toBe(false);
      }
    );

    it.each([
      "",
      "plaintext-password",
      "$2b$12$invalid-bcrypt-hash",
      "$argon2i$invalid-hash",
      "$argon2d$invalid-hash",
    ])(
      "should reject unsupported hash format case %#",
      async (hash) => {
        expect(
          await verifyPassword(password, hash)
        ).toBe(false);
      }
    );

    it.each([
      undefined,
      null,
      123456,
      {},
      [],
    ])(
      "should reject non-string stored hash case %#",
      async (hash) => {
        expect(
          await verifyPassword(
            password,
            hash as unknown as string
          )
        ).toBe(false);
      }
    );

    it("should verify hashes created using the existing seed configuration", async () => {
      const seedHash = await argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
      });

      expect(
        await verifyPassword(password, seedHash)
      ).toBe(true);
    });
  });

  // ==========================================
  // Password rehash detection
  // ==========================================

  describe("needsPasswordRehash", () => {
    it("should not require rehashing for current parameters", () => {
      expect(
        needsPasswordRehash(passwordHash)
      ).toBe(false);
    });

    it("should detect outdated memory cost", async () => {
      const oldHash = await argon2.hash(password, {
        ...PASSWORD_HASH_CONFIG,
        memoryCost: 8192,
      });

      expect(
        needsPasswordRehash(oldHash)
      ).toBe(true);

      expect(
        await verifyPassword(password, oldHash)
      ).toBe(true);
    });

    it("should detect outdated time cost", async () => {
      const oldHash = await argon2.hash(password, {
        ...PASSWORD_HASH_CONFIG,
        timeCost: 1,
      });

      expect(
        needsPasswordRehash(oldHash)
      ).toBe(true);
    });

    it("should detect different parallelism", async () => {
      const oldHash = await argon2.hash(password, {
        ...PASSWORD_HASH_CONFIG,
        parallelism: 2,
      });

      expect(
        needsPasswordRehash(oldHash)
      ).toBe(true);
    });

    it("should not require rehashing for seed-compatible hashes", async () => {
      const seedHash = await argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
      });

      expect(
        needsPasswordRehash(seedHash)
      ).toBe(false);
    });

    it.each([
      "",
      "invalid-hash",
      "$argon2i$invalid-hash",
      "$argon2d$invalid-hash",
    ])(
      "should reject unsupported rehash input case %#",
      (hash) => {
        expect(() =>
          needsPasswordRehash(hash)
        ).toThrow(
          expect.objectContaining({
            statusCode: 500,
            code: "INVALID_PASSWORD_HASH",
          })
        );
      }
    );

    it.each([
      undefined,
      null,
      123456,
      {},
      [],
    ])(
      "should reject non-string rehash input case %#",
      (hash) => {
        expect(() =>
          needsPasswordRehash(
            hash as unknown as string
          )
        ).toThrow(
          expect.objectContaining({
            statusCode: 500,
            code: "INVALID_PASSWORD_HASH",
          })
        );
      }
    );
  });
});