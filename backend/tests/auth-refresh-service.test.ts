import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  refresh,
} from "../src/modules/auth/services/refresh.service";

import {
  findActiveUserById,
} from "../src/modules/auth/repositories/user.repository";

import {
  findRefreshTokenByHash,
  claimRefreshTokenForRotation,
  createRefreshToken,
  linkReplacementToken,
  revokeTokenFamily,
} from "../src/modules/auth/repositories/refresh-token.repository";

import {
  withUserAuthTransaction,
} from "../src/modules/auth/utils/auth-transaction.util";

import {
  generateAccessToken,
} from "../src/modules/auth/utils/jwt.util";

import {
  hashRefreshToken,
  generateRefreshToken,
  isRefreshTokenExpired,
} from "../src/modules/auth/utils/refresh-token.util";

import {
  AUTH_REVOCATION_REASON,
} from "../src/modules/auth/types/auth-repository.types";

import {
  AUTH_REFRESH_FAILURE_REASON,
} from "../src/modules/auth/types/auth-service.types";

import type {
  AuthUser,
  AuthRefreshToken,
} from "../src/modules/auth/types/auth-repository.types";

import type {
  AuthTransactionClient,
  LockedAuthUser,
} from "../src/modules/auth/utils/auth-transaction.util";

/**
 * Mock user repository.
 */
vi.mock(
  "../src/modules/auth/repositories/user.repository",
  () => ({
    findActiveUserById: vi.fn(),
  })
);

/**
 * Mock refresh token repository.
 */
vi.mock(
  "../src/modules/auth/repositories/refresh-token.repository",
  () => ({
    findRefreshTokenByHash: vi.fn(),
    claimRefreshTokenForRotation: vi.fn(),
    createRefreshToken: vi.fn(),
    linkReplacementToken: vi.fn(),
    revokeTokenFamily: vi.fn(),
  })
);

/**
 * Mock transaction management.
 */
vi.mock(
  "../src/modules/auth/utils/auth-transaction.util",
  () => ({
    withUserAuthTransaction: vi.fn(),
  })
);

/**
 * Mock access token generation.
 */
vi.mock(
  "../src/modules/auth/utils/jwt.util",
  () => ({
    generateAccessToken: vi.fn(),
  })
);

/**
 * Preserve actual token format validation and
 * expiration checking while mocking generation
 * and hashing.
 */
vi.mock(
  "../src/modules/auth/utils/refresh-token.util",
  async (importOriginal) => {
    const actual = await importOriginal<
      typeof import("../src/modules/auth/utils/refresh-token.util")
    >();

    return {
      ...actual,
      hashRefreshToken: vi.fn(),
      generateRefreshToken: vi.fn(),
      isRefreshTokenExpired: vi.fn(
        actual.isRefreshTokenExpired
      ),
    };
  }
);

const mockFindActiveUserById =
  vi.mocked(findActiveUserById);

const mockFindRefreshTokenByHash =
  vi.mocked(findRefreshTokenByHash);

const mockClaimRefreshTokenForRotation =
  vi.mocked(claimRefreshTokenForRotation);

const mockCreateRefreshToken =
  vi.mocked(createRefreshToken);

const mockLinkReplacementToken =
  vi.mocked(linkReplacementToken);

const mockRevokeTokenFamily =
  vi.mocked(revokeTokenFamily);

const mockWithUserAuthTransaction =
  vi.mocked(withUserAuthTransaction);

const mockGenerateAccessToken =
  vi.mocked(generateAccessToken);

const mockHashRefreshToken =
  vi.mocked(hashRefreshToken);

const mockGenerateRefreshToken =
  vi.mocked(generateRefreshToken);

const mockIsRefreshTokenExpired =
  vi.mocked(isRefreshTokenExpired);

const USER_ID =
  "11111111-1111-4111-8111-111111111111";

const FAMILY_ID =
  "22222222-2222-4222-8222-222222222222";

const TOKEN_ID =
  "33333333-3333-4333-8333-333333333333";

const REPLACEMENT_TOKEN_ID =
  "44444444-4444-4444-8444-444444444444";

const OTHER_ID =
  "55555555-5555-4555-8555-555555555555";

const RAW_REFRESH_TOKEN =
  "a".repeat(64);

const REFRESH_TOKEN_HASH =
  "b".repeat(64);

const NEW_REFRESH_TOKEN =
  "c".repeat(64);

const NEW_REFRESH_TOKEN_HASH =
  "d".repeat(64);

const ACCESS_TOKEN =
  "mock-access-token";

const NOW =
  new Date("2026-12-01T12:00:00.000Z");

const CREATED_AT =
  new Date("2026-11-30T12:00:00.000Z");

const EXPIRES_AT =
  new Date("2026-12-07T12:00:00.000Z");

const VALID_INPUT = {
  refreshToken: RAW_REFRESH_TOKEN,
};

const INVALID_TOKEN_ERROR = {
  statusCode: 401,
  code: "INVALID_REFRESH_TOKEN",
  message: "Invalid refresh token",
};

const EXPIRED_TOKEN_ERROR = {
  statusCode: 401,
  code: "REFRESH_TOKEN_EXPIRED",
  message: "Refresh token has expired",
};

const transaction =
  {} as AuthTransactionClient;

let lockedUser: LockedAuthUser;

let transactionCompleted: boolean;

let transactionResult: unknown;

/**
 * Creates a safe authenticated user fixture.
 */
function createUser(
  overrides: Partial<AuthUser> = {}
): AuthUser {
  return {
    id: USER_ID,
    name: "WorkSphere Test User",
    email: "user@worksphere.example",
    isPlatformAdmin: false,
    isActive: true,
    emailVerifiedAt: CREATED_AT,
    ...overrides,
  };
}

/**
 * Creates a refresh token database fixture.
 */
function createToken(
  overrides: Partial<AuthRefreshToken> = {}
): AuthRefreshToken {
  return {
    id: TOKEN_ID,
    userId: USER_ID,
    familyId: FAMILY_ID,
    tokenHash: REFRESH_TOKEN_HASH,
    replacedByTokenId: null,
    expiresAt: EXPIRES_AT,
    revokedAt: null,
    lastUsedAt: null,
    revocationReason: null,
    createdAt: CREATED_AT,
    ...overrides,
  };
}

/**
 * Creates a replacement token fixture.
 */
function createReplacementToken(
  overrides: Partial<AuthRefreshToken> = {}
): AuthRefreshToken {
  return createToken({
    id: REPLACEMENT_TOKEN_ID,
    tokenHash: NEW_REFRESH_TOKEN_HASH,
    createdAt: NOW,
    ...overrides,
  });
}

/**
 * Configures different token states before
 * and after acquiring the user-level lock.
 */
function setCurrentToken(
  token: AuthRefreshToken | null
): void {
  mockFindRefreshTokenByHash
    .mockReset()
    .mockResolvedValueOnce(createToken())
    .mockResolvedValueOnce(token);
}

/**
 * Verifies that rejected requests do not
 * generate replacement tokens or access tokens.
 */
function expectNoTokenIssuance(): void {
  expect(
    mockGenerateRefreshToken
  ).not.toHaveBeenCalled();

  expect(
    mockCreateRefreshToken
  ).not.toHaveBeenCalled();

  expect(
    mockLinkReplacementToken
  ).not.toHaveBeenCalled();

  expect(
    mockGenerateAccessToken
  ).not.toHaveBeenCalled();
}

/**
 * Verifies that no token rotation was attempted.
 */
function expectNoRotation(): void {
  expect(
    mockClaimRefreshTokenForRotation
  ).not.toHaveBeenCalled();

  expectNoTokenIssuance();
}

describe("Authentication Refresh Service", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    vi.useFakeTimers({
      toFake: ["Date"],
    });

    vi.setSystemTime(NOW);

    const actualRefreshUtilities =
      await vi.importActual<
        typeof import("../src/modules/auth/utils/refresh-token.util")
      >(
        "../src/modules/auth/utils/refresh-token.util"
      );

    mockIsRefreshTokenExpired.mockImplementation(
      actualRefreshUtilities.isRefreshTokenExpired
    );

    lockedUser = {
      id: USER_ID,
      isActive: true,
    };

    transactionCompleted = false;
    transactionResult = undefined;

    mockHashRefreshToken.mockReturnValue(
      REFRESH_TOKEN_HASH
    );

    mockFindRefreshTokenByHash.mockResolvedValue(
      createToken()
    );

    mockFindActiveUserById.mockResolvedValue(
      createUser()
    );

    mockClaimRefreshTokenForRotation.mockResolvedValue(
      true
    );

    mockGenerateRefreshToken.mockReturnValue({
      refreshToken: NEW_REFRESH_TOKEN,
      tokenHash: NEW_REFRESH_TOKEN_HASH,
      expiresAt: EXPIRES_AT,
    });

    mockCreateRefreshToken.mockResolvedValue(
      createReplacementToken()
    );

    mockLinkReplacementToken.mockResolvedValue(
      true
    );

    mockRevokeTokenFamily.mockResolvedValue(
      1
    );

    mockGenerateAccessToken.mockReturnValue({
      accessToken: ACCESS_TOKEN,
      tokenType: "Bearer",
      expiresIn: 900,
    });

    /**
     * Simulate a transaction boundary.
     *
     * A returned failure result completes the
     * simulated transaction, whereas a thrown
     * exception prevents completion.
     */
    mockWithUserAuthTransaction.mockImplementation(
      async (_userId, callback) => {
        const result = await callback(
          transaction,
          lockedUser
        );

        transactionResult = result;
        transactionCompleted = true;

        return result;
      }
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Category 1:
   * Successful refresh token rotation.
   */
  describe("successful refresh token rotation", () => {
    it("should return a complete rotated authentication session", async () => {
      const result = await refresh(VALID_INPUT);

      expect(result).toEqual({
        user: createUser(),

        sessionId: FAMILY_ID,

        tokens: {
          accessToken: ACCESS_TOKEN,
          tokenType: "Bearer",
          expiresIn: 900,
          refreshToken: NEW_REFRESH_TOKEN,
          refreshTokenExpiresAt: EXPIRES_AT,
        },
      });

      expect(transactionCompleted).toBe(true);
    });

    it("should hash the raw token before the initial lookup", async () => {
      await refresh(VALID_INPUT);

      expect(
        mockHashRefreshToken
      ).toHaveBeenCalledExactlyOnceWith(
        RAW_REFRESH_TOKEN
      );

      expect(
        mockFindRefreshTokenByHash
      ).toHaveBeenNthCalledWith(
        1,
        REFRESH_TOKEN_HASH
      );

      expect(
        mockHashRefreshToken
      ).toHaveBeenCalledBefore(
        mockFindRefreshTokenByHash
      );
    });

    it("should lock the token owner and retrieve fresh token state", async () => {
      await refresh(VALID_INPUT);

      expect(
        mockWithUserAuthTransaction
      ).toHaveBeenCalledExactlyOnceWith(
        USER_ID,
        expect.any(Function)
      );

      expect(
        mockFindRefreshTokenByHash
      ).toHaveBeenNthCalledWith(
        2,
        REFRESH_TOKEN_HASH,
        transaction
      );

      expect(
        mockFindRefreshTokenByHash
      ).toHaveBeenCalledTimes(2);
    });

    it("should retrieve the active user inside the transaction", async () => {
      await refresh(VALID_INPUT);

      expect(
        mockFindActiveUserById
      ).toHaveBeenCalledExactlyOnceWith(
        USER_ID,
        transaction
      );

      expect(
        mockFindActiveUserById
      ).toHaveBeenCalledBefore(
        mockClaimRefreshTokenForRotation
      );
    });

    it("should atomically claim the old refresh token", async () => {
      await refresh(VALID_INPUT);

      expect(
        mockClaimRefreshTokenForRotation
      ).toHaveBeenCalledExactlyOnceWith(
        {
          userId: USER_ID,
          familyId: FAMILY_ID,
          tokenId: TOKEN_ID,
          currentTime: NOW,
        },
        transaction
      );

      expect(
        mockClaimRefreshTokenForRotation
      ).toHaveBeenCalledBefore(
        mockGenerateRefreshToken
      );
    });

    it("should preserve the original session deadline and store only the replacement hash", async () => {
      await refresh(VALID_INPUT);

      expect(
        mockGenerateRefreshToken
      ).toHaveBeenCalledExactlyOnceWith(
        EXPIRES_AT
      );

      expect(
        mockCreateRefreshToken
      ).toHaveBeenCalledExactlyOnceWith(
        {
          userId: USER_ID,
          familyId: FAMILY_ID,
          tokenHash: NEW_REFRESH_TOKEN_HASH,
          expiresAt: EXPIRES_AT,
        },
        transaction
      );

      const storedInput =
        mockCreateRefreshToken.mock.calls[0]?.[0];

      expect(storedInput).not.toHaveProperty(
        "refreshToken"
      );

      expect(
        JSON.stringify(storedInput)
      ).not.toContain(NEW_REFRESH_TOKEN);
    });

    it("should link the replacement before issuing an access token", async () => {
      await refresh(VALID_INPUT);

      expect(
        mockLinkReplacementToken
      ).toHaveBeenCalledExactlyOnceWith(
        {
          userId: USER_ID,
          familyId: FAMILY_ID,
          tokenId: TOKEN_ID,
          replacementTokenId:
            REPLACEMENT_TOKEN_ID,
        },
        transaction
      );

      expect(
        mockCreateRefreshToken
      ).toHaveBeenCalledBefore(
        mockLinkReplacementToken
      );

      expect(
        mockLinkReplacementToken
      ).toHaveBeenCalledBefore(
        mockGenerateAccessToken
      );

      expect(
        mockGenerateAccessToken
      ).toHaveBeenCalledExactlyOnceWith({
        userId: USER_ID,
        sessionId: FAMILY_ID,
      });
    });

    it("should return stored expiration and exclude sensitive hashes", async () => {
      const storedExpiration =
        new Date("2026-12-06T12:00:00.000Z");

      const userWithSensitiveField = {
        ...createUser(),
        passwordHash:
          "$argon2id$unexpected-sensitive-hash",
      };

      mockFindActiveUserById.mockResolvedValue(
        userWithSensitiveField
      );

      mockCreateRefreshToken.mockResolvedValue(
        createReplacementToken({
          expiresAt: storedExpiration,
        })
      );

      const result = await refresh(VALID_INPUT);

      expect(
        result.tokens.refreshTokenExpiresAt
      ).toEqual(storedExpiration);

      expect(result.user).not.toHaveProperty(
        "passwordHash"
      );

      expect(result.tokens).not.toHaveProperty(
        "tokenHash"
      );

      const serialized =
        JSON.stringify(result);

      expect(serialized).not.toContain(
        userWithSensitiveField.passwordHash
      );

      expect(serialized).not.toContain(
        REFRESH_TOKEN_HASH
      );

      expect(serialized).not.toContain(
        NEW_REFRESH_TOKEN_HASH
      );

      expect(serialized).not.toContain(
        RAW_REFRESH_TOKEN
      );
    });
  });

  /**
   * Category 2:
   * Refresh input validation.
   */
  describe("refresh input validation", () => {
    it.each([
      ["null input", null],

      ["missing refresh token", {}],

      [
        "invalid token length",
        {
          refreshToken: "a".repeat(63),
        },
      ],

      [
        "invalid hexadecimal token",
        {
          refreshToken: "g".repeat(64),
        },
      ],

      [
        "unexpected user identifier",
        {
          ...VALID_INPUT,
          userId: USER_ID,
        },
      ],
    ])("should reject %s before dependency calls", async (
      _label,
      input
    ) => {
      await expect(
        refresh(input)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(
        mockHashRefreshToken
      ).not.toHaveBeenCalled();

      expect(
        mockFindRefreshTokenByHash
      ).not.toHaveBeenCalled();

      expect(
        mockWithUserAuthTransaction
      ).not.toHaveBeenCalled();

      expectNoRotation();
    });
  });

  /**
   * Category 3:
   * Token lookup and identity consistency.
   */
  describe("token lookup and identity consistency", () => {
    it("should reject an unknown refresh token", async () => {
      mockFindRefreshTokenByHash.mockResolvedValue(
        null
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(
        mockWithUserAuthTransaction
      ).not.toHaveBeenCalled();

      expectNoRotation();
    });

    it("should reject a token missing after acquiring the lock", async () => {
      setCurrentToken(null);

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(transactionCompleted).toBe(true);

      expect(transactionResult).toEqual({
        success: false,
        reason:
          AUTH_REFRESH_FAILURE_REASON.INVALID_TOKEN,
      });

      expectNoRotation();
    });

    it("should reject a changed token identifier", async () => {
      setCurrentToken(
        createToken({
          id: OTHER_ID,
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expectNoRotation();
    });

    it("should reject a token belonging to another user", async () => {
      setCurrentToken(
        createToken({
          userId: OTHER_ID,
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expectNoRotation();
    });

    it("should reject a changed token family identifier", async () => {
      setCurrentToken(
        createToken({
          familyId: OTHER_ID,
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expectNoRotation();
    });
  });

  /**
   * Category 4:
   * Token expiration.
   */
  describe("refresh token expiration", () => {
    it("should reject an expired refresh token", async () => {
      setCurrentToken(
        createToken({
          expiresAt: new Date(
            NOW.getTime() - 1000
          ),
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        EXPIRED_TOKEN_ERROR
      );

      expect(transactionResult).toEqual({
        success: false,
        reason:
          AUTH_REFRESH_FAILURE_REASON.EXPIRED_TOKEN,
      });

      expectNoRotation();
    });

    it("should reject a token at its exact expiration boundary", async () => {
      setCurrentToken(
        createToken({
          expiresAt: NOW,
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        EXPIRED_TOKEN_ERROR
      );

      expect(
        mockIsRefreshTokenExpired
      ).toHaveBeenCalledWith(
        NOW,
        NOW
      );

      expectNoRotation();
    });

    it("should evaluate expiration using time captured after acquiring the lock", async () => {
      const timeAfterLock = new Date(
        NOW.getTime() + 5000
      );

      const token = createToken({
        expiresAt: new Date(
          NOW.getTime() + 1000
        ),
      });

      mockFindRefreshTokenByHash.mockResolvedValue(
        token
      );

      mockWithUserAuthTransaction.mockImplementation(
        async (_userId, callback) => {
          vi.setSystemTime(timeAfterLock);

          const result = await callback(
            transaction,
            lockedUser
          );

          transactionResult = result;
          transactionCompleted = true;

          return result;
        }
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        EXPIRED_TOKEN_ERROR
      );

      expect(
        mockIsRefreshTokenExpired
      ).toHaveBeenCalledWith(
        token.expiresAt,
        timeAfterLock
      );

      expectNoRotation();
    });
  });

  /**
   * Category 5:
   * Revocation and token reuse detection.
   */
  describe("token revocation and reuse detection", () => {
    it("should revoke the entire family when a rotated token is reused", async () => {
      setCurrentToken(
        createToken({
          revokedAt: CREATED_AT,
          revocationReason:
            AUTH_REVOCATION_REASON.ROTATED,
          replacedByTokenId:
            REPLACEMENT_TOKEN_ID,
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(
        mockRevokeTokenFamily
      ).toHaveBeenCalledExactlyOnceWith(
        {
          userId: USER_ID,
          familyId: FAMILY_ID,
          revokedAt: NOW,
          reason:
            AUTH_REVOCATION_REASON.TOKEN_REUSE,
        },
        transaction
      );

      expect(transactionCompleted).toBe(true);

      expect(transactionResult).toEqual({
        success: false,
        reason:
          AUTH_REFRESH_FAILURE_REASON.TOKEN_REUSE,
      });

      expectNoRotation();
    });

    it("should reject repeated reuse even when no active tokens remain", async () => {
      setCurrentToken(
        createToken({
          revokedAt: CREATED_AT,
          revocationReason:
            AUTH_REVOCATION_REASON.ROTATED,
          replacedByTokenId:
            REPLACEMENT_TOKEN_ID,
        })
      );

      mockRevokeTokenFamily.mockResolvedValue(0);

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(transactionCompleted).toBe(true);

      expect(
        mockRevokeTokenFamily
      ).toHaveBeenCalledTimes(1);

      expectNoRotation();
    });

    it("should reject a logged-out token without reuse revocation", async () => {
      setCurrentToken(
        createToken({
          revokedAt: CREATED_AT,
          revocationReason:
            AUTH_REVOCATION_REASON.LOGOUT,
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(transactionResult).toEqual({
        success: false,
        reason:
          AUTH_REFRESH_FAILURE_REASON.REVOKED_TOKEN,
      });

      expect(
        mockRevokeTokenFamily
      ).not.toHaveBeenCalled();

      expectNoRotation();
    });

    it("should reject an expired rotated token before reuse detection", async () => {
      setCurrentToken(
        createToken({
          expiresAt: NOW,
          revokedAt: CREATED_AT,
          revocationReason:
            AUTH_REVOCATION_REASON.ROTATED,
          replacedByTokenId:
            REPLACEMENT_TOKEN_ID,
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        EXPIRED_TOKEN_ERROR
      );

      expect(
        mockRevokeTokenFamily
      ).not.toHaveBeenCalled();

      expectNoRotation();
    });

    it("should reject an inconsistent unrevoked token with a replacement", async () => {
      setCurrentToken(
        createToken({
          revokedAt: null,
          replacedByTokenId:
            REPLACEMENT_TOKEN_ID,
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(
        mockRevokeTokenFamily
      ).not.toHaveBeenCalled();

      expectNoRotation();
    });
  });

  /**
   * Category 6:
   * Account status validation.
   */
  describe("account status validation", () => {
    it("should reject an inactive locked user", async () => {
      lockedUser = {
        id: USER_ID,
        isActive: false,
      };

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(transactionResult).toEqual({
        success: false,
        reason:
          AUTH_REFRESH_FAILURE_REASON.INACTIVE_USER,
      });

      expect(
        mockFindActiveUserById
      ).not.toHaveBeenCalled();

      expectNoRotation();
    });

    it("should reject a user missing from the active user lookup", async () => {
      mockFindActiveUserById.mockResolvedValue(
        null
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(transactionResult).toEqual({
        success: false,
        reason:
          AUTH_REFRESH_FAILURE_REASON.INACTIVE_USER,
      });

      expectNoRotation();
    });
  });

  /**
   * Category 7:
   * Atomic token claim and fresh state.
   */
  describe("atomic token claim", () => {
    it("should reject a token when the atomic rotation claim fails", async () => {
      mockClaimRefreshTokenForRotation.mockResolvedValue(
        false
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(
        mockClaimRefreshTokenForRotation
      ).toHaveBeenCalledTimes(1);

      expect(transactionCompleted).toBe(true);

      expectNoTokenIssuance();
    });

    it("should use fresh revoked state instead of the initial active token state", async () => {
      setCurrentToken(
        createToken({
          revokedAt: NOW,
          revocationReason:
            AUTH_REVOCATION_REASON.ROTATED,
          replacedByTokenId:
            REPLACEMENT_TOKEN_ID,
        })
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_TOKEN_ERROR
      );

      expect(
        mockFindRefreshTokenByHash
      ).toHaveBeenCalledTimes(2);

      expect(
        mockRevokeTokenFamily
      ).toHaveBeenCalledTimes(1);

      expect(transactionCompleted).toBe(true);

      expectNoRotation();
    });
  });

  /**
   * Category 8:
   * Dependency and transaction failures.
   */
  describe("dependency and transaction failures", () => {
    it("should propagate refresh token hashing failures", async () => {
      const failure = new Error(
        "Refresh token hashing failed"
      );

      mockHashRefreshToken.mockImplementation(
        () => {
          throw failure;
        }
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockFindRefreshTokenByHash
      ).not.toHaveBeenCalled();

      expectNoRotation();
    });

    it("should propagate initial token lookup failures", async () => {
      const failure = new Error(
        "Token repository unavailable"
      );

      mockFindRefreshTokenByHash.mockRejectedValue(
        failure
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockWithUserAuthTransaction
      ).not.toHaveBeenCalled();

      expectNoRotation();
    });

    it("should propagate transaction acquisition failures", async () => {
      const failure = new Error(
        "Transaction unavailable"
      );

      mockWithUserAuthTransaction.mockRejectedValue(
        failure
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(transactionCompleted).toBe(false);

      expectNoRotation();
    });

    it("should propagate fresh token lookup failures", async () => {
      const failure = new Error(
        "Fresh token lookup failed"
      );

      mockFindRefreshTokenByHash
        .mockResolvedValueOnce(createToken())
        .mockRejectedValueOnce(failure);

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(transactionCompleted).toBe(false);

      expectNoRotation();
    });

    it("should propagate token family revocation failures", async () => {
      const failure = new Error(
        "Token family revocation failed"
      );

      setCurrentToken(
        createToken({
          revokedAt: CREATED_AT,
          revocationReason:
            AUTH_REVOCATION_REASON.ROTATED,
          replacedByTokenId:
            REPLACEMENT_TOKEN_ID,
        })
      );

      mockRevokeTokenFamily.mockRejectedValue(
        failure
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(transactionCompleted).toBe(false);

      expectNoRotation();
    });

    it("should propagate replacement token generation failures", async () => {
      const failure = new Error(
        "Replacement generation failed"
      );

      mockGenerateRefreshToken.mockImplementation(
        () => {
          throw failure;
        }
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockClaimRefreshTokenForRotation
      ).toHaveBeenCalledTimes(1);

      expect(
        mockCreateRefreshToken
      ).not.toHaveBeenCalled();

      expect(
        mockGenerateAccessToken
      ).not.toHaveBeenCalled();

      expect(transactionCompleted).toBe(false);
    });

    it("should propagate replacement token storage failures", async () => {
      const failure = new Error(
        "Replacement storage failed"
      );

      mockCreateRefreshToken.mockRejectedValue(
        failure
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockLinkReplacementToken
      ).not.toHaveBeenCalled();

      expect(
        mockGenerateAccessToken
      ).not.toHaveBeenCalled();

      expect(transactionCompleted).toBe(false);
    });

    it("should throw a rotation error when the replacement cannot be linked", async () => {
      mockLinkReplacementToken.mockResolvedValue(
        false
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toMatchObject({
        statusCode: 500,
        code: "REFRESH_TOKEN_ROTATION_FAILED",
        message: "Refresh token rotation failed",
      });

      expect(
        mockCreateRefreshToken
      ).toHaveBeenCalledTimes(1);

      expect(
        mockGenerateAccessToken
      ).not.toHaveBeenCalled();

      expect(transactionCompleted).toBe(false);
    });

    it("should propagate access token generation failures", async () => {
      const failure = new Error(
        "Access token generation failed"
      );

      mockGenerateAccessToken.mockImplementation(
        () => {
          throw failure;
        }
      );

      await expect(
        refresh(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockLinkReplacementToken
      ).toHaveBeenCalledTimes(1);

      expect(transactionCompleted).toBe(false);
    });
  });
});