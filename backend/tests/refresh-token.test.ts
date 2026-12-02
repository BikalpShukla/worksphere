import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";

import { createHash } from "node:crypto";

import {
  REFRESH_TOKEN_CONFIG,
} from "../src/config/refresh-token.config";

import {
  isValidRefreshToken,
  isValidRefreshTokenHash,
  hashRefreshToken,
  verifyRefreshTokenHash,
  calculateRefreshTokenExpiry,
  isRefreshTokenExpired,
  generateRefreshToken,
  generateRefreshTokenSession,
} from "../src/modules/auth/utils/refresh-token.util";

const VALID_TOKEN = "a".repeat(64);

const OTHER_TOKEN = "b".repeat(64);

const FIXED_TIME = new Date(
  "2026-01-01T00:00:00.000Z"
);

const INVALID_VALUES: unknown[] = [
  "",
  " ",
  "a".repeat(63),
  "a".repeat(65),
  "A".repeat(64),
  "g".repeat(64),
  "a".repeat(63) + "\n",
  "a".repeat(63) + " ",
  "a".repeat(63) + "-",
  null,
  undefined,
  123,
  {},
  [],
];

describe("WorkSphere Refresh Token Tests", () => {
  beforeEach(() => {
    vi.useFakeTimers();

    vi.setSystemTime(FIXED_TIME);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ========================================
  // 1. Security configuration
  // ========================================

  describe("Security configuration", () => {
    it("should use 32 random bytes", () => {
      expect(
        REFRESH_TOKEN_CONFIG.randomBytes
      ).toBe(32);
    });

    it("should use hexadecimal encoding", () => {
      expect(
        REFRESH_TOKEN_CONFIG.encoding
      ).toBe("hex");
    });

    it("should generate 64-character tokens", () => {
      expect(
        REFRESH_TOKEN_CONFIG.tokenLength
      ).toBe(64);
    });

    it("should use SHA-256 hashing", () => {
      expect(
        REFRESH_TOKEN_CONFIG.hashAlgorithm
      ).toBe("sha256");
    });

    it("should use hexadecimal hash encoding", () => {
      expect(
        REFRESH_TOKEN_CONFIG.hashEncoding
      ).toBe("hex");
    });

    it("should generate 64-character hashes", () => {
      expect(
        REFRESH_TOKEN_CONFIG.hashLength
      ).toBe(64);
    });

    it("should use the configured seven-day TTL", () => {
      expect(
        REFRESH_TOKEN_CONFIG.expiresInSeconds
      ).toBe(604800);
    });

    it("should freeze the configuration", () => {
      expect(
        Object.isFrozen(REFRESH_TOKEN_CONFIG)
      ).toBe(true);
    });
  });

  // ========================================
  // 2. Raw token format validation
  // ========================================

  describe("Refresh token format", () => {
    it("should accept valid hexadecimal tokens", () => {
      expect(
        isValidRefreshToken(VALID_TOKEN)
      ).toBe(true);
    });

    it("should accept mixed hexadecimal digits", () => {
      expect(
        isValidRefreshToken(
          "0123456789abcdef".repeat(4)
        )
      ).toBe(true);
    });

    it.each(INVALID_VALUES)(
      "should reject invalid token case %#",
      (value) => {
        expect(
          isValidRefreshToken(value)
        ).toBe(false);
      }
    );
  });

  // ========================================
  // 3. Stored hash format validation
  // ========================================

  describe("Refresh token hash format", () => {
    it("should accept valid hexadecimal hashes", () => {
      expect(
        isValidRefreshTokenHash(
          "f".repeat(64)
        )
      ).toBe(true);
    });

    it("should accept mixed hexadecimal hashes", () => {
      expect(
        isValidRefreshTokenHash(
          "0123456789abcdef".repeat(4)
        )
      ).toBe(true);
    });

    it.each(INVALID_VALUES)(
      "should reject invalid hash case %#",
      (value) => {
        expect(
          isValidRefreshTokenHash(value)
        ).toBe(false);
      }
    );
  });

  // ========================================
  // 4. SHA-256 hashing
  // ========================================

  describe("Refresh token hashing", () => {
    it("should generate a valid hash", () => {
      expect(
        isValidRefreshTokenHash(
          hashRefreshToken(VALID_TOKEN)
        )
      ).toBe(true);
    });

    it("should match independent SHA-256 hashing", () => {
      const expected = createHash("sha256")
        .update(VALID_TOKEN, "utf8")
        .digest("hex");

      expect(
        hashRefreshToken(VALID_TOKEN)
      ).toBe(expected);
    });

    it("should generate deterministic hashes", () => {
      expect(
        hashRefreshToken(VALID_TOKEN)
      ).toBe(
        hashRefreshToken(VALID_TOKEN)
      );
    });

    it("should generate different hashes for different tokens", () => {
      expect(
        hashRefreshToken(VALID_TOKEN)
      ).not.toBe(
        hashRefreshToken(OTHER_TOKEN)
      );
    });

    it("should not return the raw token as its hash", () => {
      expect(
        hashRefreshToken(VALID_TOKEN)
      ).not.toBe(VALID_TOKEN);
    });

    it.each(INVALID_VALUES)(
      "should reject invalid hashing input case %#",
      (value) => {
        expect(() =>
          hashRefreshToken(value as string)
        ).toThrow(
          expect.objectContaining({
            statusCode: 401,
            code: "INVALID_REFRESH_TOKEN",
          })
        );
      }
    );
  });

  // ========================================
  // 5. Hash verification
  // ========================================

  describe("Refresh token hash verification", () => {
    it("should accept the correct token", () => {
      const hash =
        hashRefreshToken(VALID_TOKEN);

      expect(
        verifyRefreshTokenHash(
          VALID_TOKEN,
          hash
        )
      ).toBe(true);
    });

    it("should reject a different token", () => {
      const hash =
        hashRefreshToken(VALID_TOKEN);

      expect(
        verifyRefreshTokenHash(
          OTHER_TOKEN,
          hash
        )
      ).toBe(false);
    });

    it("should reject a modified hash", () => {
      const hash =
        hashRefreshToken(VALID_TOKEN);

      const modifiedHash =
        (hash[0] === "a" ? "b" : "a") +
        hash.slice(1);

      expect(
        verifyRefreshTokenHash(
          VALID_TOKEN,
          modifiedHash
        )
      ).toBe(false);
    });

    it.each(INVALID_VALUES)(
      "should reject invalid verification token case %#",
      (value) => {
        expect(
          verifyRefreshTokenHash(
            value as string,
            hashRefreshToken(VALID_TOKEN)
          )
        ).toBe(false);
      }
    );

    it.each(INVALID_VALUES)(
      "should reject invalid stored hash case %#",
      (value) => {
        expect(
          verifyRefreshTokenHash(
            VALID_TOKEN,
            value as string
          )
        ).toBe(false);
      }
    );
  });

  // ========================================
  // 6. Expiration calculation
  // ========================================

  describe("Expiration calculation", () => {
    it("should calculate the configured lifetime", () => {
      const expiry =
        calculateRefreshTokenExpiry();

      expect(
        expiry.getTime() -
          FIXED_TIME.getTime()
      ).toBe(
        REFRESH_TOKEN_CONFIG.expiresInSeconds *
          1000
      );
    });

    it("should accept an explicit issuance time", () => {
      const issuedAt = new Date(
        "2026-02-01T00:00:00.000Z"
      );

      expect(
        calculateRefreshTokenExpiry(
          issuedAt
        ).toISOString()
      ).toBe(
        "2026-02-08T00:00:00.000Z"
      );
    });

    it("should not mutate the issuance date", () => {
      const issuedAt = new Date(FIXED_TIME);

      const original =
        issuedAt.getTime();

      calculateRefreshTokenExpiry(
        issuedAt
      );

      expect(
        issuedAt.getTime()
      ).toBe(original);
    });

    it.each([
      new Date(NaN),
      null,
      "2026-01-01",
      123,
      {},
    ])(
      "should reject invalid issuance date case %#",
      (value) => {
        expect(() =>
          calculateRefreshTokenExpiry(
            value as Date
          )
        ).toThrow(
          expect.objectContaining({
            statusCode: 500,
            code: "INVALID_REFRESH_TOKEN_ISSUED_AT",
          })
        );
      }
    );

    it("should reject expiration date overflow", () => {
      const maximumDate = new Date(
        8_640_000_000_000_000
      );

      expect(() =>
        calculateRefreshTokenExpiry(
          maximumDate
        )
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "INVALID_REFRESH_TOKEN_EXPIRATION",
        })
      );
    });
  });

  // ========================================
  // 7. Expiration validation
  // ========================================

  describe("Expiration validation", () => {
    it("should accept a future expiration", () => {
      expect(
        isRefreshTokenExpired(
          new Date(
            FIXED_TIME.getTime() + 1
          )
        )
      ).toBe(false);
    });

    it("should reject a past expiration", () => {
      expect(
        isRefreshTokenExpired(
          new Date(
            FIXED_TIME.getTime() - 1
          )
        )
      ).toBe(true);
    });

    it("should reject the exact expiration boundary", () => {
      expect(
        isRefreshTokenExpired(
          FIXED_TIME
        )
      ).toBe(true);
    });

    it("should accept an explicit current time", () => {
      const expiresAt = new Date(
        FIXED_TIME.getTime() + 1000
      );

      expect(
        isRefreshTokenExpired(
          expiresAt,
          FIXED_TIME
        )
      ).toBe(false);
    });

    it.each([
      new Date(NaN),
      null,
      "invalid",
      123,
    ])(
      "should reject invalid expiration case %#",
      (value) => {
        expect(() =>
          isRefreshTokenExpired(
            value as Date
          )
        ).toThrow(
          expect.objectContaining({
            statusCode: 500,
            code: "INVALID_REFRESH_TOKEN_EXPIRATION",
          })
        );
      }
    );

    it.each([
      new Date(NaN),
      null,
      "invalid",
      123,
    ])(
      "should reject invalid current time case %#",
      (value) => {
        expect(() =>
          isRefreshTokenExpired(
            FIXED_TIME,
            value as Date
          )
        ).toThrow(
          expect.objectContaining({
            statusCode: 500,
            code: "INVALID_REFRESH_TOKEN_EXPIRATION",
          })
        );
      }
    );
  });

  // ========================================
  // 8. Secure token generation
  // ========================================

  describe("Refresh token generation", () => {
    it("should generate a valid raw token", () => {
      const result =
        generateRefreshToken();

      expect(
        isValidRefreshToken(
          result.refreshToken
        )
      ).toBe(true);
    });

    it("should generate a valid token hash", () => {
      const result =
        generateRefreshToken();

      expect(
        isValidRefreshTokenHash(
          result.tokenHash
        )
      ).toBe(true);
    });

    it("should generate a matching token and hash", () => {
      const result =
        generateRefreshToken();

      expect(
        verifyRefreshTokenHash(
          result.refreshToken,
          result.tokenHash
        )
      ).toBe(true);
    });

    it("should generate a future expiration", () => {
      const result =
        generateRefreshToken();

      expect(
        isRefreshTokenExpired(
          result.expiresAt
        )
      ).toBe(false);
    });

    it("should use the configured lifetime", () => {
      const result =
        generateRefreshToken();

      expect(
        result.expiresAt.getTime() -
          FIXED_TIME.getTime()
      ).toBe(
        REFRESH_TOKEN_CONFIG.expiresInSeconds *
          1000
      );
    });

    it("should generate different raw tokens", () => {
      expect(
        generateRefreshToken().refreshToken
      ).not.toBe(
        generateRefreshToken().refreshToken
      );
    });

    it("should generate different token hashes", () => {
      expect(
        generateRefreshToken().tokenHash
      ).not.toBe(
        generateRefreshToken().tokenHash
      );
    });

    it("should generate 100 unique tokens", () => {
      const tokens = Array.from(
        { length: 100 },
        () =>
          generateRefreshToken().refreshToken
      );

      expect(
        new Set(tokens).size
      ).toBe(100);
    });

    it("should generate 100 unique hashes", () => {
      const hashes = Array.from(
        { length: 100 },
        () =>
          generateRefreshToken().tokenHash
      );

      expect(
        new Set(hashes).size
      ).toBe(100);
    });
  });

  // ========================================
  // 9. Absolute session expiration
  // ========================================

  describe("Absolute session expiration", () => {
    it("should preserve an earlier session deadline", () => {
      const deadline = new Date(
        FIXED_TIME.getTime() + 3600000
      );

      const result =
        generateRefreshToken(deadline);

      expect(
        result.expiresAt.getTime()
      ).toBe(deadline.getTime());
    });

    it("should cap a later deadline at the configured TTL", () => {
      const deadline = new Date(
        FIXED_TIME.getTime() +
          30 * 86400000
      );

      const result =
        generateRefreshToken(deadline);

      expect(
        result.expiresAt.getTime()
      ).toBe(
        calculateRefreshTokenExpiry()
          .getTime()
      );
    });

    it("should reject an expired session", () => {
      const deadline = new Date(
        FIXED_TIME.getTime() - 1
      );

      expect(() =>
        generateRefreshToken(deadline)
      ).toThrow(
        expect.objectContaining({
          statusCode: 401,
          code: "REFRESH_TOKEN_EXPIRED",
        })
      );
    });

    it("should reject the exact session expiration boundary", () => {
      expect(() =>
        generateRefreshToken(FIXED_TIME)
      ).toThrow(
        expect.objectContaining({
          statusCode: 401,
          code: "REFRESH_TOKEN_EXPIRED",
        })
      );
    });

    it("should reject an invalid session deadline", () => {
      expect(() =>
        generateRefreshToken(
          new Date(NaN)
        )
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "INVALID_REFRESH_TOKEN_EXPIRATION",
        })
      );
    });

    it("should preserve the deadline across repeated rotations", () => {
      const session =
        generateRefreshTokenSession();

      vi.setSystemTime(
        new Date(
          FIXED_TIME.getTime() +
            2 * 86400000
        )
      );

      const firstRotation =
        generateRefreshToken(
          session.expiresAt
        );

      vi.setSystemTime(
        new Date(
          FIXED_TIME.getTime() +
            5 * 86400000
        )
      );

      const secondRotation =
        generateRefreshToken(
          firstRotation.expiresAt
        );

      expect(
        secondRotation.expiresAt.getTime()
      ).toBe(
        session.expiresAt.getTime()
      );
    });

    it("should reject rotation after the original session expires", () => {
      const session =
        generateRefreshTokenSession();

      vi.setSystemTime(
        session.expiresAt
      );

      expect(() =>
        generateRefreshToken(
          session.expiresAt
        )
      ).toThrow(
        expect.objectContaining({
          statusCode: 401,
          code: "REFRESH_TOKEN_EXPIRED",
        })
      );
    });

    it("should not mutate the supplied session deadline", () => {
      const deadline = new Date(
        FIXED_TIME.getTime() + 3600000
      );

      const original =
        deadline.getTime();

      const result =
        generateRefreshToken(deadline);

      expect(
        deadline.getTime()
      ).toBe(original);

      expect(
        result.expiresAt
      ).not.toBe(deadline);
    });
  });

  // ========================================
  // 10. Session generation
  // ========================================

  describe("Refresh token session generation", () => {
    it("should generate a UUID v4 family identifier", () => {
      const session =
        generateRefreshTokenSession();

      expect(
        session.familyId
      ).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
      );
    });

    it("should generate unique family identifiers", () => {
      expect(
        generateRefreshTokenSession().familyId
      ).not.toBe(
        generateRefreshTokenSession().familyId
      );
    });

    it("should generate a valid session token", () => {
      const session =
        generateRefreshTokenSession();

      expect(
        isValidRefreshToken(
          session.refreshToken
        )
      ).toBe(true);
    });

    it("should generate a matching session hash", () => {
      const session =
        generateRefreshTokenSession();

      expect(
        verifyRefreshTokenHash(
          session.refreshToken,
          session.tokenHash
        )
      ).toBe(true);
    });

    it("should generate a valid session expiration", () => {
      const session =
        generateRefreshTokenSession();

      expect(
        isRefreshTokenExpired(
          session.expiresAt
        )
      ).toBe(false);
    });

    it("should generate 100 unique session families", () => {
      const families = Array.from(
        { length: 100 },
        () =>
          generateRefreshTokenSession()
            .familyId
      );

      expect(
        new Set(families).size
      ).toBe(100);
    });
  });
});