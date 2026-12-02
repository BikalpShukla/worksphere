import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from "vitest";

import {
  randomBytes,
  randomUUID,
  createHash,
  timingSafeEqual,
} from "node:crypto";

import {
  hashRefreshToken,
  verifyRefreshTokenHash,
  generateRefreshToken,
  generateRefreshTokenSession,
} from "../src/modules/auth/utils/refresh-token.util";

// ==========================================
// Mock Node.js cryptographic functions
// ==========================================

vi.mock("node:crypto", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("node:crypto")
    >();

  return {
    ...actual,

    randomBytes: vi.fn(),

    randomUUID: vi.fn(),

    createHash: vi.fn(),

    timingSafeEqual: vi.fn(),
  };
});

const VALID_TOKEN = "a".repeat(64);

const VALID_HASH = "b".repeat(64);

const FAMILY_ID =
  "12345678-1234-4123-8123-123456789abc";

const mockRandomBytes =
  vi.mocked(randomBytes);

const mockRandomUUID =
  vi.mocked(randomUUID);

const mockCreateHash =
  vi.mocked(createHash);

const mockTimingSafeEqual =
  vi.mocked(timingSafeEqual);

const mockUpdate = vi.fn();

const mockDigest = vi.fn();

describe(
  "WorkSphere Refresh Token Error Handling",
  () => {
    beforeEach(() => {
      vi.resetAllMocks();

      mockRandomBytes.mockReturnValue(
        Buffer.alloc(32, 0xaa) as never
      );

      mockRandomUUID.mockReturnValue(
        FAMILY_ID
      );

      mockUpdate.mockReturnValue({
        digest: mockDigest,
      });

      mockDigest.mockReturnValue(
        VALID_HASH
      );

      mockCreateHash.mockReturnValue({
        update: mockUpdate,
      } as unknown as ReturnType<
        typeof createHash
      >);

      mockTimingSafeEqual.mockReturnValue(
        true
      );
    });

    // ======================================
    // 1. Hashing failures
    // ======================================

    it("should use SHA-256 with UTF-8 input and hexadecimal output", () => {
      hashRefreshToken(VALID_TOKEN);

      expect(
        mockCreateHash
      ).toHaveBeenCalledExactlyOnceWith(
        "sha256"
      );

      expect(
        mockUpdate
      ).toHaveBeenCalledExactlyOnceWith(
        VALID_TOKEN,
        "utf8"
      );

      expect(
        mockDigest
      ).toHaveBeenCalledExactlyOnceWith(
        "hex"
      );
    });

    it("should not hash invalid tokens", () => {
      expect(() =>
        hashRefreshToken("invalid")
      ).toThrow(
        expect.objectContaining({
          statusCode: 401,
          code: "INVALID_REFRESH_TOKEN",
        })
      );

      expect(
        mockCreateHash
      ).not.toHaveBeenCalled();
    });

    it("should handle hash initialization failures", () => {
      mockCreateHash.mockImplementation(
        () => {
          throw new Error(
            "Internal crypto failure"
          );
        }
      );

      expect(() =>
        hashRefreshToken(VALID_TOKEN)
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "REFRESH_TOKEN_HASHING_FAILED",
        })
      );
    });

    it("should handle hash update failures", () => {
      mockUpdate.mockImplementation(
        () => {
          throw new Error(
            "Internal update failure"
          );
        }
      );

      expect(() =>
        hashRefreshToken(VALID_TOKEN)
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "REFRESH_TOKEN_HASHING_FAILED",
        })
      );
    });

    it("should handle hash digest failures", () => {
      mockDigest.mockImplementation(
        () => {
          throw new Error(
            "Internal digest failure"
          );
        }
      );

      expect(() =>
        hashRefreshToken(VALID_TOKEN)
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "REFRESH_TOKEN_HASHING_FAILED",
        })
      );
    });

    it.each([
      "",
      "invalid-hash",
      "A".repeat(64),
    ])(
      "should reject invalid generated hash case %#",
      (value) => {
        mockDigest.mockReturnValue(value);

        expect(() =>
          hashRefreshToken(VALID_TOKEN)
        ).toThrow(
          expect.objectContaining({
            statusCode: 500,
            code: "REFRESH_TOKEN_HASHING_FAILED",
          })
        );
      }
    );

    it("should not expose raw tokens in hashing errors", () => {
      mockCreateHash.mockImplementation(
        () => {
          throw new Error(VALID_TOKEN);
        }
      );

      expect(() =>
        hashRefreshToken(VALID_TOKEN)
      ).toThrow(
        /^Refresh token hashing failed$/
      );
    });

    // ======================================
    // 2. Hash comparison failures
    // ======================================

    it("should use constant-time hash comparison", () => {
      expect(
        verifyRefreshTokenHash(
          VALID_TOKEN,
          VALID_HASH
        )
      ).toBe(true);

      expect(
        mockTimingSafeEqual
      ).toHaveBeenCalledExactlyOnceWith(
        Buffer.from(VALID_HASH, "hex"),
        Buffer.from(VALID_HASH, "hex")
      );
    });

    it("should return false when comparison fails", () => {
      mockTimingSafeEqual.mockReturnValue(
        false
      );

      expect(
        verifyRefreshTokenHash(
          VALID_TOKEN,
          VALID_HASH
        )
      ).toBe(false);
    });

    it("should not compare malformed tokens", () => {
      expect(
        verifyRefreshTokenHash(
          "invalid",
          VALID_HASH
        )
      ).toBe(false);

      expect(
        mockTimingSafeEqual
      ).not.toHaveBeenCalled();
    });

    it("should not compare malformed hashes", () => {
      expect(
        verifyRefreshTokenHash(
          VALID_TOKEN,
          "invalid"
        )
      ).toBe(false);

      expect(
        mockTimingSafeEqual
      ).not.toHaveBeenCalled();
    });

    it("should handle comparison exceptions safely", () => {
      mockTimingSafeEqual.mockImplementation(
        () => {
          throw new Error(
            "Internal comparison failure"
          );
        }
      );

      expect(() =>
        verifyRefreshTokenHash(
          VALID_TOKEN,
          VALID_HASH
        )
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "REFRESH_TOKEN_VERIFICATION_FAILED",
        })
      );
    });

    it("should handle hashing failures during verification", () => {
      mockCreateHash.mockImplementation(
        () => {
          throw new Error(
            "Internal hash failure"
          );
        }
      );

      expect(() =>
        verifyRefreshTokenHash(
          VALID_TOKEN,
          VALID_HASH
        )
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "REFRESH_TOKEN_VERIFICATION_FAILED",
        })
      );
    });

    it("should not expose credentials in verification errors", () => {
      mockTimingSafeEqual.mockImplementation(
        () => {
          throw new Error(
            VALID_TOKEN + VALID_HASH
          );
        }
      );

      expect(() =>
        verifyRefreshTokenHash(
          VALID_TOKEN,
          VALID_HASH
        )
      ).toThrow(
        /^Refresh token verification failed$/
      );
    });

    // ======================================
    // 3. Random token generation failures
    // ======================================

    it("should request exactly 32 random bytes", () => {
      const result =
        generateRefreshToken();

      expect(
        mockRandomBytes
      ).toHaveBeenCalledExactlyOnceWith(
        32
      );

      expect(
        result.refreshToken
      ).toBe(VALID_TOKEN);

      expect(
        result.tokenHash
      ).toBe(VALID_HASH);
    });

    it("should handle random byte generation failures", () => {
      mockRandomBytes.mockImplementation(
        () => {
          throw new Error(
            "Random generator failure"
          );
        }
      );

      expect(() =>
        generateRefreshToken()
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "REFRESH_TOKEN_GENERATION_FAILED",
        })
      );
    });

    it.each([0, 16, 33])(
      "should reject invalid random byte length %i",
      (size) => {
        mockRandomBytes.mockReturnValue(
          Buffer.alloc(size) as never
        );

        expect(() =>
          generateRefreshToken()
        ).toThrow(
          expect.objectContaining({
            statusCode: 500,
            code: "REFRESH_TOKEN_GENERATION_FAILED",
          })
        );
      }
    );

    it("should handle hashing failure during token generation", () => {
      mockCreateHash.mockImplementation(
        () => {
          throw new Error(
            "Internal hash failure"
          );
        }
      );

      expect(() =>
        generateRefreshToken()
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "REFRESH_TOKEN_GENERATION_FAILED",
        })
      );
    });

    it("should not generate tokens for expired sessions", () => {
      const expired = new Date(
        Date.now() - 1000
      );

      expect(() =>
        generateRefreshToken(expired)
      ).toThrow(
        expect.objectContaining({
          statusCode: 401,
          code: "REFRESH_TOKEN_EXPIRED",
        })
      );

      expect(
        mockRandomBytes
      ).not.toHaveBeenCalled();
    });

    it("should not expose credentials in generation errors", () => {
      mockRandomBytes.mockImplementation(
        () => {
          throw new Error(VALID_TOKEN);
        }
      );

      expect(() =>
        generateRefreshToken()
      ).toThrow(
        /^Refresh token generation failed$/
      );
    });

    // ======================================
    // 4. Session generation failures
    // ======================================

    it("should generate a session family UUID", () => {
      const session =
        generateRefreshTokenSession();

      expect(
        mockRandomUUID
      ).toHaveBeenCalledTimes(1);

      expect(
        session.familyId
      ).toBe(FAMILY_ID);
    });

    it("should handle UUID generation failures", () => {
      mockRandomUUID.mockImplementation(
        () => {
          throw new Error(
            "UUID generation failure"
          );
        }
      );

      expect(() =>
        generateRefreshTokenSession()
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "REFRESH_TOKEN_SESSION_GENERATION_FAILED",
        })
      );
    });

    it("should handle token generation failures during session creation", () => {
      mockRandomBytes.mockImplementation(
        () => {
          throw new Error(
            "Random generation failure"
          );
        }
      );

      expect(() =>
        generateRefreshTokenSession()
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "REFRESH_TOKEN_SESSION_GENERATION_FAILED",
        })
      );
    });

    it("should not expose credentials in session errors", () => {
      mockRandomUUID.mockImplementation(
        () => {
          throw new Error(VALID_TOKEN);
        }
      );

      expect(() =>
        generateRefreshTokenSession()
      ).toThrow(
        /^Refresh token session generation failed$/
      );
    });
  }
);