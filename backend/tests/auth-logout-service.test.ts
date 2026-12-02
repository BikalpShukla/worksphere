import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  logout,
  logoutAll,
} from "../src/modules/auth/services/logout.service";

import {
  revokeTokenFamily,
  revokeAllUserSessions,
} from "../src/modules/auth/repositories/refresh-token.repository";

import {
  withUserAuthTransaction,
} from "../src/modules/auth/utils/auth-transaction.util";

import {
  AUTH_REVOCATION_REASON,
} from "../src/modules/auth/types/auth-repository.types";

import { AppError } from "../src/errors/AppError";

import type {
  AuthTransactionClient,
  LockedAuthUser,
} from "../src/modules/auth/utils/auth-transaction.util";

/**
 * Mock refresh token repository.
 */
vi.mock(
  "../src/modules/auth/repositories/refresh-token.repository",
  () => ({
    revokeTokenFamily: vi.fn(),
    revokeAllUserSessions: vi.fn(),
  })
);

/**
 * Mock authentication transaction management.
 */
vi.mock(
  "../src/modules/auth/utils/auth-transaction.util",
  () => ({
    withUserAuthTransaction: vi.fn(),
  })
);

const mockRevokeTokenFamily =
  vi.mocked(revokeTokenFamily);

const mockRevokeAllUserSessions =
  vi.mocked(revokeAllUserSessions);

const mockWithUserAuthTransaction =
  vi.mocked(withUserAuthTransaction);

/**
 * Test identifiers.
 */
const USER_ID =
  "11111111-1111-4111-8111-111111111111";

const FAMILY_ID =
  "22222222-2222-4222-8222-222222222222";

const SECOND_FAMILY_ID =
  "33333333-3333-4333-8333-333333333333";

const THIRD_FAMILY_ID =
  "44444444-4444-4444-8444-444444444444";

const OTHER_USER_ID =
  "55555555-5555-4555-8555-555555555555";

const NOW =
  new Date("2026-12-01T12:00:00.000Z");

const LOGOUT_INPUT = {
  userId: USER_ID,
  sessionId: FAMILY_ID,
};

const LOGOUT_ALL_INPUT = {
  userId: USER_ID,
};

const INVALID_AUTHENTICATION_ERROR = {
  statusCode: 401,
  code: "INVALID_AUTHENTICATION_CREDENTIALS",
  message: "Invalid authentication credentials",
};

/**
 * Mock the Prisma transaction query used
 * to retrieve distinct session families.
 */
const mockFindMany = vi.fn<
  (input: unknown) => Promise<
    Array<{ familyId: string }>
  >
>();

const transaction = {
  refreshToken: {
    findMany: mockFindMany,
  },
} as unknown as AuthTransactionClient;

let lockedUser: LockedAuthUser;

let transactionCompleted: boolean;

/**
 * Verify that invalid input does not
 * trigger any database operations.
 */
function expectNoDatabaseOperations(): void {
  expect(
    mockWithUserAuthTransaction
  ).not.toHaveBeenCalled();

  expect(
    mockFindMany
  ).not.toHaveBeenCalled();

  expect(
    mockRevokeTokenFamily
  ).not.toHaveBeenCalled();

  expect(
    mockRevokeAllUserSessions
  ).not.toHaveBeenCalled();
}

describe("Authentication Logout Service", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.useFakeTimers({
      toFake: ["Date"],
    });

    vi.setSystemTime(NOW);

    transactionCompleted = false;

    lockedUser = {
      id: USER_ID,
      isActive: true,
    };

    mockRevokeTokenFamily.mockResolvedValue(1);

    mockRevokeAllUserSessions.mockResolvedValue(3);

    mockFindMany.mockResolvedValue([
      {
        familyId: FAMILY_ID,
      },
      {
        familyId: SECOND_FAMILY_ID,
      },
      {
        familyId: THIRD_FAMILY_ID,
      },
    ]);

    /**
     * Simulate successful transaction completion.
     *
     * If the callback throws, the completion
     * flag remains false.
     */
    mockWithUserAuthTransaction.mockImplementation(
      async (_userId, callback) => {
        const result = await callback(
          transaction,
          lockedUser
        );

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
   * Current session logout.
   */
  describe("current session logout", () => {
    it("should revoke the current session successfully", async () => {
      const result = await logout(LOGOUT_INPUT);

      expect(result).toEqual({
        revokedSessions: 1,
      });

      expect(transactionCompleted).toBe(true);

      expect(
        mockRevokeAllUserSessions
      ).not.toHaveBeenCalled();

      expect(
        mockFindMany
      ).not.toHaveBeenCalled();
    });

    it("should acquire the authenticated user's transaction lock", async () => {
      await logout(LOGOUT_INPUT);

      expect(
        mockWithUserAuthTransaction
      ).toHaveBeenCalledExactlyOnceWith(
        USER_ID,
        expect.any(Function)
      );

      expect(
        mockWithUserAuthTransaction
      ).toHaveBeenCalledBefore(
        mockRevokeTokenFamily
      );
    });

    it("should revoke only the specified user and session family", async () => {
      await logout(LOGOUT_INPUT);

      expect(
        mockRevokeTokenFamily
      ).toHaveBeenCalledExactlyOnceWith(
        {
          userId: USER_ID,
          familyId: FAMILY_ID,
          revokedAt: NOW,
          reason: AUTH_REVOCATION_REASON.LOGOUT,
        },
        transaction
      );
    });

    it("should count multiple revoked token records as one session", async () => {
      mockRevokeTokenFamily.mockResolvedValue(5);

      const result = await logout(LOGOUT_INPUT);

      expect(result).toEqual({
        revokedSessions: 1,
      });

      expect(transactionCompleted).toBe(true);
    });

    it("should handle repeated logout without reporting additional revoked sessions", async () => {
      mockRevokeTokenFamily
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(0);

      const firstResult =
        await logout(LOGOUT_INPUT);

      const secondResult =
        await logout(LOGOUT_INPUT);

      expect(firstResult).toEqual({
        revokedSessions: 1,
      });

      expect(secondResult).toEqual({
        revokedSessions: 0,
      });

      expect(
        mockRevokeTokenFamily
      ).toHaveBeenCalledTimes(2);
    });

    it("should capture the revocation timestamp after acquiring the lock", async () => {
      const timeAfterLock = new Date(
        NOW.getTime() + 5000
      );

      mockWithUserAuthTransaction.mockImplementation(
        async (_userId, callback) => {
          vi.setSystemTime(timeAfterLock);

          const result = await callback(
            transaction,
            lockedUser
          );

          transactionCompleted = true;

          return result;
        }
      );

      await logout(LOGOUT_INPUT);

      expect(
        mockRevokeTokenFamily
      ).toHaveBeenCalledExactlyOnceWith(
        {
          userId: USER_ID,
          familyId: FAMILY_ID,
          revokedAt: timeAfterLock,
          reason: AUTH_REVOCATION_REASON.LOGOUT,
        },
        transaction
      );
    });
  });

  /**
   * Category 2:
   * Logout all sessions.
   */
  describe("logout all sessions", () => {
    it("should revoke all sessions belonging to the authenticated user", async () => {
      const result = await logoutAll(
        LOGOUT_ALL_INPUT
      );

      expect(result).toEqual({
        revokedSessions: 3,
      });

      expect(transactionCompleted).toBe(true);

      expect(
        mockRevokeTokenFamily
      ).not.toHaveBeenCalled();
    });

    it("should acquire the user lock before querying session families", async () => {
      await logoutAll(LOGOUT_ALL_INPUT);

      expect(
        mockWithUserAuthTransaction
      ).toHaveBeenCalledExactlyOnceWith(
        USER_ID,
        expect.any(Function)
      );

      expect(
        mockWithUserAuthTransaction
      ).toHaveBeenCalledBefore(
        mockFindMany
      );
    });

    it("should query only distinct unrevoked session families belonging to the user", async () => {
      await logoutAll(LOGOUT_ALL_INPUT);

      expect(
        mockFindMany
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          userId: USER_ID,
          revokedAt: null,
        },

        distinct: ["familyId"],

        select: {
          familyId: true,
        },
      });
    });

    it("should count session families instead of individual token records", async () => {
      mockFindMany.mockResolvedValue([
        {
          familyId: FAMILY_ID,
        },
        {
          familyId: SECOND_FAMILY_ID,
        },
      ]);

      mockRevokeAllUserSessions.mockResolvedValue(8);

      const result = await logoutAll(
        LOGOUT_ALL_INPUT
      );

      expect(result).toEqual({
        revokedSessions: 2,
      });

      expect(
        mockRevokeAllUserSessions
      ).toHaveBeenCalledExactlyOnceWith(
        {
          userId: USER_ID,
          revokedAt: NOW,
          reason: AUTH_REVOCATION_REASON.LOGOUT,
        },
        transaction
      );

      expect(
        mockFindMany
      ).toHaveBeenCalledBefore(
        mockRevokeAllUserSessions
      );
    });

    it("should handle repeated logout all when no unrevoked sessions remain", async () => {
      mockFindMany
        .mockResolvedValueOnce([
          {
            familyId: FAMILY_ID,
          },
          {
            familyId: SECOND_FAMILY_ID,
          },
        ])
        .mockResolvedValueOnce([]);

      mockRevokeAllUserSessions
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(0);

      const firstResult = await logoutAll(
        LOGOUT_ALL_INPUT
      );

      const secondResult = await logoutAll(
        LOGOUT_ALL_INPUT
      );

      expect(firstResult).toEqual({
        revokedSessions: 2,
      });

      expect(secondResult).toEqual({
        revokedSessions: 0,
      });

      expect(
        mockRevokeAllUserSessions
      ).toHaveBeenCalledTimes(2);
    });

    it("should capture the revocation timestamp after querying session families", async () => {
      const timeAfterQuery = new Date(
        NOW.getTime() + 3000
      );

      mockFindMany.mockImplementation(
        async () => {
          vi.setSystemTime(timeAfterQuery);

          return [
            {
              familyId: FAMILY_ID,
            },
          ];
        }
      );

      mockRevokeAllUserSessions.mockResolvedValue(1);

      const result = await logoutAll(
        LOGOUT_ALL_INPUT
      );

      expect(result).toEqual({
        revokedSessions: 1,
      });

      expect(
        mockRevokeAllUserSessions
      ).toHaveBeenCalledExactlyOnceWith(
        {
          userId: USER_ID,
          revokedAt: timeAfterQuery,
          reason: AUTH_REVOCATION_REASON.LOGOUT,
        },
        transaction
      );
    });
  });

  /**
   * Category 3:
   * Current session logout input validation.
   */
  describe("logout input validation", () => {
    it.each([
      [
        "null input",
        null,
      ],

      [
        "missing user identifier",
        {
          sessionId: FAMILY_ID,
        },
      ],

      [
        "missing session identifier",
        {
          userId: USER_ID,
        },
      ],

      [
        "invalid user identifier",
        {
          userId: "invalid-user-id",
          sessionId: FAMILY_ID,
        },
      ],

      [
        "invalid session identifier",
        {
          userId: USER_ID,
          sessionId: "invalid-session-id",
        },
      ],

      [
        "unexpected target user identifier",
        {
          ...LOGOUT_INPUT,
          targetUserId: OTHER_USER_ID,
        },
      ],
    ])("should reject %s before database operations", async (
      _label,
      input
    ) => {
      await expect(
        logout(input)
      ).rejects.toMatchObject(
        INVALID_AUTHENTICATION_ERROR
      );

      expectNoDatabaseOperations();
    });
  });

  /**
   * Category 4:
   * Logout-all input validation.
   */
  describe("logout all input validation", () => {
    it.each([
      [
        "null input",
        null,
      ],

      [
        "missing user identifier",
        {},
      ],

      [
        "invalid user identifier",
        {
          userId: "invalid-user-id",
        },
      ],

      [
        "non-string user identifier",
        {
          userId: 12345,
        },
      ],

      [
        "unexpected session identifier",
        {
          userId: USER_ID,
          sessionId: FAMILY_ID,
        },
      ],
    ])("should reject %s before database operations", async (
      _label,
      input
    ) => {
      await expect(
        logoutAll(input)
      ).rejects.toMatchObject(
        INVALID_AUTHENTICATION_ERROR
      );

      expectNoDatabaseOperations();
    });
  });

  /**
   * Category 5:
   * Transaction and dependency failures.
   */
  describe("transaction and dependency failures", () => {
    it("should propagate current session transaction acquisition failures", async () => {
      const failure = new Error(
        "Authentication transaction unavailable"
      );

      mockWithUserAuthTransaction.mockRejectedValue(
        failure
      );

      await expect(
        logout(LOGOUT_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockRevokeTokenFamily
      ).not.toHaveBeenCalled();

      expect(transactionCompleted).toBe(false);
    });

    it("should propagate current session revocation failures", async () => {
      const failure = new Error(
        "Token family revocation failed"
      );

      mockRevokeTokenFamily.mockRejectedValue(
        failure
      );

      await expect(
        logout(LOGOUT_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockRevokeTokenFamily
      ).toHaveBeenCalledTimes(1);

      expect(transactionCompleted).toBe(false);
    });

    it("should propagate missing-user authentication errors during logout all", async () => {
      const failure = new AppError(
        "Invalid authentication credentials",
        401,
        "INVALID_AUTHENTICATION_CREDENTIALS"
      );

      mockWithUserAuthTransaction.mockRejectedValue(
        failure
      );

      await expect(
        logoutAll(LOGOUT_ALL_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockFindMany
      ).not.toHaveBeenCalled();

      expect(
        mockRevokeAllUserSessions
      ).not.toHaveBeenCalled();

      expect(transactionCompleted).toBe(false);
    });

    it("should propagate session family lookup failures without attempting revocation", async () => {
      const failure = new Error(
        "Session family lookup failed"
      );

      mockFindMany.mockRejectedValue(
        failure
      );

      await expect(
        logoutAll(LOGOUT_ALL_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockRevokeAllUserSessions
      ).not.toHaveBeenCalled();

      expect(transactionCompleted).toBe(false);
    });

    it("should propagate all-session revocation failures", async () => {
      const failure = new Error(
        "All-session revocation failed"
      );

      mockRevokeAllUserSessions.mockRejectedValue(
        failure
      );

      await expect(
        logoutAll(LOGOUT_ALL_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockFindMany
      ).toHaveBeenCalledTimes(1);

      expect(
        mockRevokeAllUserSessions
      ).toHaveBeenCalledTimes(1);

      expect(transactionCompleted).toBe(false);
    });
  });
});