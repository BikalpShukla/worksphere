import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  AppError,
} from "../src/errors/AppError";

import {
  login,
  toAuthenticatedUser,
} from "../src/modules/auth/services/session.service";

import {
  verifyCredentials,
} from "../src/modules/auth/services/credential.service";

import {
  findUserByEmail,
} from "../src/modules/auth/repositories/user.repository";

import {
  createRefreshToken,
} from "../src/modules/auth/repositories/refresh-token.repository";

import {
  withUserAuthTransaction,
} from "../src/modules/auth/utils/auth-transaction.util";

import {
  generateAccessToken,
} from "../src/modules/auth/utils/jwt.util";

import {
  generateRefreshTokenSession,
} from "../src/modules/auth/utils/refresh-token.util";

import type {
  AuthTransactionClient,
  LockedAuthUser,
} from "../src/modules/auth/utils/auth-transaction.util";

import type {
  AuthUserCredentials,
  AuthRefreshToken,
} from "../src/modules/auth/types/auth-repository.types";

/**
 * Mock credential verification.
 */
vi.mock(
  "../src/modules/auth/services/credential.service",
  () => ({
    verifyCredentials: vi.fn(),
  })
);

/**
 * Mock user repository.
 */
vi.mock(
  "../src/modules/auth/repositories/user.repository",
  () => ({
    findUserByEmail: vi.fn(),
  })
);

/**
 * Mock refresh token repository.
 */
vi.mock(
  "../src/modules/auth/repositories/refresh-token.repository",
  () => ({
    createRefreshToken: vi.fn(),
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
 * Mock JWT generation.
 */
vi.mock(
  "../src/modules/auth/utils/jwt.util",
  () => ({
    generateAccessToken: vi.fn(),
  })
);

/**
 * Mock refresh token generation.
 */
vi.mock(
  "../src/modules/auth/utils/refresh-token.util",
  () => ({
    generateRefreshTokenSession: vi.fn(),
  })
);

const mockVerifyCredentials =
  vi.mocked(verifyCredentials);

const mockFindUserByEmail =
  vi.mocked(findUserByEmail);

const mockCreateRefreshToken =
  vi.mocked(createRefreshToken);

const mockWithUserAuthTransaction =
  vi.mocked(withUserAuthTransaction);

const mockGenerateAccessToken =
  vi.mocked(generateAccessToken);

const mockGenerateRefreshTokenSession =
  vi.mocked(generateRefreshTokenSession);

const USER_ID =
  "11111111-1111-4111-8111-111111111111";

const FAMILY_ID =
  "22222222-2222-4222-8222-222222222222";

const TOKEN_ID =
  "33333333-3333-4333-8333-333333333333";

const OTHER_USER_ID =
  "44444444-4444-4444-8444-444444444444";

const EMAIL =
  "user@worksphere.example";

const PASSWORD =
  "WorkSphere-Test-Password@123";

const PASSWORD_HASH =
  "$argon2id$mock-password-hash";

const RAW_REFRESH_TOKEN =
  "a".repeat(64);

const REFRESH_TOKEN_HASH =
  "b".repeat(64);

const ACCESS_TOKEN =
  "mock-access-token";

const EXPIRES_AT =
  new Date("2030-01-01T00:00:00.000Z");

const CREATED_AT =
  new Date("2026-01-01T00:00:00.000Z");

const VALID_INPUT = {
  email: EMAIL,
  password: PASSWORD,
};

const INVALID_CREDENTIALS_ERROR = {
  statusCode: 401,
  code: "INVALID_AUTHENTICATION_CREDENTIALS",
  message: "Invalid authentication credentials",
};

/**
 * Transaction identity used by mocked repositories.
 *
 * No real Prisma database methods are called.
 */
const transaction =
  {} as AuthTransactionClient;

let lockedUser: LockedAuthUser;

/**
 * Creates an isolated credential fixture.
 */
function createUser(
  overrides: Partial<AuthUserCredentials> = {}
): AuthUserCredentials {
  return {
    id: USER_ID,
    name: "WorkSphere Test User",
    email: EMAIL,
    passwordHash: PASSWORD_HASH,
    isActive: true,
    isPlatformAdmin: false,
    emailVerifiedAt: CREATED_AT,
    ...overrides,
  };
}

/**
 * Creates a stored refresh token fixture.
 */
function createStoredToken(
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
 * Verify that rejected authentication attempts
 * never generate or persist new tokens.
 */
function expectNoSessionCreation(): void {
  expect(
    mockGenerateRefreshTokenSession
  ).not.toHaveBeenCalled();

  expect(
    mockCreateRefreshToken
  ).not.toHaveBeenCalled();

  expect(
    mockGenerateAccessToken
  ).not.toHaveBeenCalled();
}

describe("Authentication Session Service", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    lockedUser = {
      id: USER_ID,
      isActive: true,
    };

    mockVerifyCredentials.mockResolvedValue({
      user: createUser(),
    });

    mockFindUserByEmail.mockResolvedValue(
      createUser()
    );

    mockGenerateRefreshTokenSession.mockReturnValue({
      familyId: FAMILY_ID,
      refreshToken: RAW_REFRESH_TOKEN,
      tokenHash: REFRESH_TOKEN_HASH,
      expiresAt: EXPIRES_AT,
    });

    mockCreateRefreshToken.mockResolvedValue(
      createStoredToken()
    );

    mockGenerateAccessToken.mockReturnValue({
      accessToken: ACCESS_TOKEN,
      tokenType: "Bearer",
      expiresIn: 900,
    });

    mockWithUserAuthTransaction.mockImplementation(
      async (_userId, callback) => {
        return callback(
          transaction,
          lockedUser
        );
      }
    );
  });

  /**
   * Category 1:
   * Safe authenticated user mapping.
   */
  describe("toAuthenticatedUser", () => {
    it("should map only safe authenticated user fields", () => {
      const result =
        toAuthenticatedUser(createUser());

      expect(result).toEqual({
        id: USER_ID,
        name: "WorkSphere Test User",
        email: EMAIL,
        isPlatformAdmin: false,
        isActive: true,
        emailVerifiedAt: CREATED_AT,
      });
    });

    it("should exclude the password hash", () => {
      const result =
        toAuthenticatedUser(createUser());

      expect(result).not.toHaveProperty(
        "passwordHash"
      );

      expect(
        JSON.stringify(result)
      ).not.toContain(PASSWORD_HASH);
    });

    it("should preserve platform administrator status", () => {
      const result = toAuthenticatedUser(
        createUser({
          isPlatformAdmin: true,
        })
      );

      expect(
        result.isPlatformAdmin
      ).toBe(true);
    });

    it("should preserve unverified email status", () => {
      const result = toAuthenticatedUser(
        createUser({
          emailVerifiedAt: null,
        })
      );

      expect(
        result.emailVerifiedAt
      ).toBeNull();
    });

    it("should preserve account status", () => {
      const result = toAuthenticatedUser(
        createUser({
          isActive: false,
        })
      );

      expect(result.isActive).toBe(false);
    });
  });

  /**
   * Category 2:
   * Successful login and session creation.
   */
  describe("successful login", () => {
    it("should return a complete authentication session", async () => {
      const result = await login(VALID_INPUT);

      expect(result).toEqual({
        user: {
          id: USER_ID,
          name: "WorkSphere Test User",
          email: EMAIL,
          isPlatformAdmin: false,
          isActive: true,
          emailVerifiedAt: CREATED_AT,
        },

        sessionId: FAMILY_ID,

        tokens: {
          accessToken: ACCESS_TOKEN,
          tokenType: "Bearer",
          expiresIn: 900,
          refreshToken: RAW_REFRESH_TOKEN,
          refreshTokenExpiresAt: EXPIRES_AT,
        },
      });
    });

    it("should verify credentials before acquiring the transaction lock", async () => {
      await login(VALID_INPUT);

      expect(
        mockVerifyCredentials
      ).toHaveBeenCalledExactlyOnceWith(
        VALID_INPUT
      );

      expect(
        mockVerifyCredentials
      ).toHaveBeenCalledBefore(
        mockWithUserAuthTransaction
      );
    });

    it("should acquire the lock for the verified user", async () => {
      await login(VALID_INPUT);

      expect(
        mockWithUserAuthTransaction
      ).toHaveBeenCalledExactlyOnceWith(
        USER_ID,
        expect.any(Function)
      );
    });

    it("should retrieve current credentials inside the transaction", async () => {
      await login(VALID_INPUT);

      expect(
        mockFindUserByEmail
      ).toHaveBeenCalledExactlyOnceWith(
        EMAIL,
        transaction
      );

      expect(
        mockWithUserAuthTransaction
      ).toHaveBeenCalledBefore(
        mockFindUserByEmail
      );
    });

    it("should generate a refresh token family and persist only its hash", async () => {
      await login(VALID_INPUT);

      expect(
        mockGenerateRefreshTokenSession
      ).toHaveBeenCalledTimes(1);

      expect(
        mockCreateRefreshToken
      ).toHaveBeenCalledExactlyOnceWith(
        {
          userId: USER_ID,
          familyId: FAMILY_ID,
          tokenHash: REFRESH_TOKEN_HASH,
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
      ).not.toContain(RAW_REFRESH_TOKEN);
    });

    it("should generate an access token using the stable family ID", async () => {
      await login(VALID_INPUT);

      expect(
        mockGenerateAccessToken
      ).toHaveBeenCalledExactlyOnceWith({
        userId: USER_ID,
        sessionId: FAMILY_ID,
      });

      expect(
        mockCreateRefreshToken
      ).toHaveBeenCalledBefore(
        mockGenerateAccessToken
      );
    });

    it("should return the expiration stored by the repository", async () => {
      const storedExpiration =
        new Date("2029-12-31T23:59:59.000Z");

      mockCreateRefreshToken.mockResolvedValue(
        createStoredToken({
          expiresAt: storedExpiration,
        })
      );

      const result = await login(VALID_INPUT);

      expect(
        result.tokens.refreshTokenExpiresAt
      ).toEqual(storedExpiration);
    });

    it("should return current user information without exposing hashes", async () => {
      mockFindUserByEmail.mockResolvedValue(
        createUser({
          name: "Updated User Name",
          isPlatformAdmin: true,
        })
      );

      const result = await login(VALID_INPUT);

      expect(result.user.name).toBe(
        "Updated User Name"
      );

      expect(
        result.user.isPlatformAdmin
      ).toBe(true);

      expect(result.user).not.toHaveProperty(
        "passwordHash"
      );

      expect(result.tokens).not.toHaveProperty(
        "tokenHash"
      );

      const serialized =
        JSON.stringify(result);

      expect(serialized).not.toContain(
        PASSWORD_HASH
      );

      expect(serialized).not.toContain(
        REFRESH_TOKEN_HASH
      );

      expect(serialized).not.toContain(
        PASSWORD
      );
    });
  });

  /**
   * Category 3:
   * Account status and stale credential protection.
   */
  describe("account and credential consistency", () => {
    it("should reject an account disabled before acquiring the lock", async () => {
      lockedUser = {
        id: USER_ID,
        isActive: false,
      };

      await expect(
        login(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );

      expect(
        mockFindUserByEmail
      ).not.toHaveBeenCalled();

      expectNoSessionCreation();
    });

    it("should reject a user missing during the current credential lookup", async () => {
      mockFindUserByEmail.mockResolvedValue(
        null
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );

      expectNoSessionCreation();
    });

    it("should reject credentials belonging to a different user ID", async () => {
      mockFindUserByEmail.mockResolvedValue(
        createUser({
          id: OTHER_USER_ID,
        })
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );

      expectNoSessionCreation();
    });

    it("should reject an inactive current user", async () => {
      mockFindUserByEmail.mockResolvedValue(
        createUser({
          isActive: false,
        })
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );

      expectNoSessionCreation();
    });

    it("should reject credentials when the password hash has changed", async () => {
      mockFindUserByEmail.mockResolvedValue(
        createUser({
          passwordHash:
            "$argon2id$changed-password-hash",
        })
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );

      expectNoSessionCreation();
    });
  });

  /**
   * Category 4:
   * Credential verification failures.
   */
  describe("credential verification failure", () => {
    it("should propagate invalid login input errors", async () => {
      const failure = new AppError(
        "Invalid login input",
        400,
        "INVALID_LOGIN_INPUT"
      );

      mockVerifyCredentials.mockRejectedValue(
        failure
      );

      await expect(
        login({
          email: "invalid-email",
          password: "",
        })
      ).rejects.toBe(failure);

      expect(
        mockWithUserAuthTransaction
      ).not.toHaveBeenCalled();

      expectNoSessionCreation();
    });

    it("should propagate invalid credential errors", async () => {
      const failure = new AppError(
        "Invalid authentication credentials",
        401,
        "INVALID_AUTHENTICATION_CREDENTIALS"
      );

      mockVerifyCredentials.mockRejectedValue(
        failure
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockWithUserAuthTransaction
      ).not.toHaveBeenCalled();

      expectNoSessionCreation();
    });

    it("should propagate credential dependency failures", async () => {
      const failure = new Error(
        "Credential verification unavailable"
      );

      mockVerifyCredentials.mockRejectedValue(
        failure
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockWithUserAuthTransaction
      ).not.toHaveBeenCalled();

      expectNoSessionCreation();
    });
  });

  /**
   * Category 5:
   * Dependency and transaction failures.
   */
  describe("dependency and transaction failures", () => {
    it("should propagate transaction acquisition failures", async () => {
      const failure = new Error(
        "Transaction unavailable"
      );

      mockWithUserAuthTransaction.mockRejectedValue(
        failure
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockFindUserByEmail
      ).not.toHaveBeenCalled();

      expectNoSessionCreation();
    });

    it("should propagate current credential lookup failures", async () => {
      const failure = new Error(
        "User repository unavailable"
      );

      mockFindUserByEmail.mockRejectedValue(
        failure
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toBe(failure);

      expectNoSessionCreation();
    });

    it("should stop session creation when refresh token generation fails", async () => {
      const failure = new Error(
        "Refresh token generation failed"
      );

      mockGenerateRefreshTokenSession.mockImplementation(
        () => {
          throw failure;
        }
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockCreateRefreshToken
      ).not.toHaveBeenCalled();

      expect(
        mockGenerateAccessToken
      ).not.toHaveBeenCalled();
    });

    it("should not issue an access token when refresh token storage fails", async () => {
      const failure = new Error(
        "Refresh token storage failed"
      );

      mockCreateRefreshToken.mockRejectedValue(
        failure
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockGenerateAccessToken
      ).not.toHaveBeenCalled();
    });

    it("should propagate access token generation failure from the transaction", async () => {
      const failure = new Error(
        "Access token generation failed"
      );

      mockGenerateAccessToken.mockImplementation(
        () => {
          throw failure;
        }
      );

      await expect(
        login(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockCreateRefreshToken
      ).toHaveBeenCalledTimes(1);

      expect(
        mockGenerateAccessToken
      ).toHaveBeenCalledTimes(1);
    });
  });
});