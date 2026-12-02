import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// ==========================================
// Mock Prisma Client
// ==========================================

const databaseMock = vi.hoisted(() => ({
  refreshToken: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
  },
}));

vi.mock("../src/config/database", () => ({
  prisma: databaseMock,
}));

// ==========================================
// Repository Imports
// ==========================================

import {
  createRefreshToken,
  findRefreshTokenByHash,
  findRefreshTokenById,
  claimRefreshTokenForRotation,
  linkReplacementToken,
  findActiveSession,
  revokeRefreshToken,
  revokeTokenFamily,
  revokeAllUserSessions,
} from "../src/modules/auth/repositories/refresh-token.repository";

import {
  AUTH_REFRESH_TOKEN_SELECT,
  AUTH_SESSION_SELECT,
  AUTH_USER_SELECT,
  AUTH_REVOCATION_REASON,
} from "../src/modules/auth/types/auth-repository.types";

import type {
  AuthRepositoryClient,
  AuthRefreshToken,
  AuthSession,
  AuthRevocationReason,
  CreateRefreshTokenInput,
} from "../src/modules/auth/types/auth-repository.types";

// ==========================================
// Test Fixtures
// ==========================================

const USER_ID =
  "11111111-1111-4111-8111-111111111111";

const FAMILY_ID =
  "22222222-2222-4222-8222-222222222222";

const TOKEN_ID =
  "33333333-3333-4333-8333-333333333333";

const REPLACEMENT_TOKEN_ID =
  "44444444-4444-4444-8444-444444444444";

const TOKEN_HASH = "a".repeat(64);

const CURRENT_TIME = new Date(
  "2026-01-01T00:00:00.000Z"
);

const EXPIRES_AT = new Date(
  "2099-01-01T00:00:00.000Z"
);

const INVALID_DATE = new Date("invalid");

const tokenIdentity = {
  userId: USER_ID,
  familyId: FAMILY_ID,
  tokenId: TOKEN_ID,
};

const sessionIdentity = {
  userId: USER_ID,
  familyId: FAMILY_ID,
};

const createInput: CreateRefreshTokenInput = {
  ...sessionIdentity,
  tokenHash: TOKEN_HASH,
  expiresAt: EXPIRES_AT,
};

const claimInput = {
  ...tokenIdentity,
  currentTime: CURRENT_TIME,
};

const replacementInput = {
  ...tokenIdentity,
  replacementTokenId: REPLACEMENT_TOKEN_ID,
};

const sessionInput = {
  ...sessionIdentity,
  currentTime: CURRENT_TIME,
};

const revocationInput = {
  ...tokenIdentity,
  revokedAt: CURRENT_TIME,
  reason: AUTH_REVOCATION_REASON.LOGOUT,
};

const tokenRecord: AuthRefreshToken = {
  id: TOKEN_ID,
  userId: USER_ID,
  familyId: FAMILY_ID,
  tokenHash: TOKEN_HASH,
  expiresAt: EXPIRES_AT,
  revokedAt: null,
  replacedByTokenId: null,
  lastUsedAt: null,
  revocationReason: null,
  createdAt: CURRENT_TIME,
};

const sessionRecord: AuthSession = {
  id: TOKEN_ID,
  userId: USER_ID,
  familyId: FAMILY_ID,
  expiresAt: EXPIRES_AT,
  revokedAt: null,
  user: {
    id: USER_ID,
    name: "Test User",
    email: "test@worksphere.example",
    isActive: true,
    isPlatformAdmin: false,
    emailVerifiedAt: CURRENT_TIME,
  },
};

const client =
  databaseMock as unknown as AuthRepositoryClient;

// ==========================================
// Refresh Token Repository Tests
// ==========================================

describe("Authentication Refresh Token Repository", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  // ========================================
  // 1. Create Refresh Token
  // ========================================

  describe("createRefreshToken", () => {
    it("should create a refresh token record", async () => {
      databaseMock.refreshToken.create.mockResolvedValue(
        tokenRecord
      );

      const result = await createRefreshToken(
        createInput
      );

      expect(result).toEqual(tokenRecord);
    });

    it("should persist the expected fields and token hash", async () => {
      databaseMock.refreshToken.create.mockResolvedValue(
        tokenRecord
      );

      await createRefreshToken(createInput);

      expect(
        databaseMock.refreshToken.create
      ).toHaveBeenCalledExactlyOnceWith({
        data: {
          userId: USER_ID,
          familyId: FAMILY_ID,
          tokenHash: TOKEN_HASH,
          expiresAt: EXPIRES_AT,
        },
        select: AUTH_REFRESH_TOKEN_SELECT,
      });
    });

    it.each([
      "",
      "invalid-hash",
      "a".repeat(63),
      "a".repeat(65),
      "g".repeat(64),
      "A".repeat(64),
    ])("should reject invalid token hash: %s", async (hash) => {
      await expect(
        createRefreshToken({
          ...createInput,
          tokenHash: hash,
        })
      ).rejects.toMatchObject({
        statusCode: 500,
        code: "INVALID_REFRESH_TOKEN_HASH",
      });

      expect(
        databaseMock.refreshToken.create
      ).not.toHaveBeenCalled();
    });

    it("should reject an invalid expiration date", async () => {
      await expect(
        createRefreshToken({
          ...createInput,
          expiresAt: INVALID_DATE,
        })
      ).rejects.toMatchObject({
        statusCode: 500,
        code: "INVALID_REFRESH_TOKEN_EXPIRATION",
      });

      expect(
        databaseMock.refreshToken.create
      ).not.toHaveBeenCalled();
    });

    it("should reject a non-Date expiration value", async () => {
      await expect(
        createRefreshToken({
          ...createInput,
          expiresAt: "2099-01-01" as unknown as Date,
        })
      ).rejects.toMatchObject({
        code: "INVALID_REFRESH_TOKEN_EXPIRATION",
      });

      expect(
        databaseMock.refreshToken.create
      ).not.toHaveBeenCalled();
    });

    it("should reject an expired token", async () => {
      await expect(
        createRefreshToken({
          ...createInput,
          expiresAt: new Date(0),
        })
      ).rejects.toMatchObject({
        code: "INVALID_REFRESH_TOKEN_EXPIRATION",
      });

      expect(
        databaseMock.refreshToken.create
      ).not.toHaveBeenCalled();
    });

    it("should reject expiration equal to current time", async () => {
      const now = Date.now();

      const clock = vi
        .spyOn(Date, "now")
        .mockReturnValue(now);

      try {
        await expect(
          createRefreshToken({
            ...createInput,
            expiresAt: new Date(now),
          })
        ).rejects.toMatchObject({
          code: "INVALID_REFRESH_TOKEN_EXPIRATION",
        });
      } finally {
        clock.mockRestore();
      }
    });

    it("should propagate database creation errors", async () => {
      const error = new Error("Database failure");

      databaseMock.refreshToken.create.mockRejectedValue(
        error
      );

      await expect(
        createRefreshToken(createInput)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // 2. Find Refresh Token by Hash
  // ========================================

  describe("findRefreshTokenByHash", () => {
    it("should return a matching token", async () => {
      databaseMock.refreshToken.findUnique.mockResolvedValue(
        tokenRecord
      );

      expect(
        await findRefreshTokenByHash(TOKEN_HASH)
      ).toEqual(tokenRecord);
    });

    it("should query using the token hash", async () => {
      databaseMock.refreshToken.findUnique.mockResolvedValue(
        tokenRecord
      );

      await findRefreshTokenByHash(TOKEN_HASH);

      expect(
        databaseMock.refreshToken.findUnique
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          tokenHash: TOKEN_HASH,
        },
        select: AUTH_REFRESH_TOKEN_SELECT,
      });
    });

    it("should return null for an unknown hash", async () => {
      databaseMock.refreshToken.findUnique.mockResolvedValue(
        null
      );

      expect(
        await findRefreshTokenByHash(TOKEN_HASH)
      ).toBeNull();
    });

    it.each([
      "",
      "invalid",
      "g".repeat(64),
      "A".repeat(64),
    ])("should skip database lookup for invalid hash: %s", async (hash) => {
      expect(
        await findRefreshTokenByHash(hash)
      ).toBeNull();

      expect(
        databaseMock.refreshToken.findUnique
      ).not.toHaveBeenCalled();
    });

    it("should return revoked tokens for reuse detection", async () => {
      const revokedToken = {
        ...tokenRecord,
        revokedAt: CURRENT_TIME,
        revocationReason:
          AUTH_REVOCATION_REASON.ROTATED,
      };

      databaseMock.refreshToken.findUnique.mockResolvedValue(
        revokedToken
      );

      expect(
        await findRefreshTokenByHash(TOKEN_HASH)
      ).toEqual(revokedToken);
    });

    it("should return expired tokens for historical lookup", async () => {
      const expiredToken = {
        ...tokenRecord,
        expiresAt: new Date(0),
      };

      databaseMock.refreshToken.findUnique.mockResolvedValue(
        expiredToken
      );

      expect(
        await findRefreshTokenByHash(TOKEN_HASH)
      ).toEqual(expiredToken);
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database failure");

      databaseMock.refreshToken.findUnique.mockRejectedValue(
        error
      );

      await expect(
        findRefreshTokenByHash(TOKEN_HASH)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // 3. Find Refresh Token by ID
  // ========================================

  describe("findRefreshTokenById", () => {
    it("should return a matching token", async () => {
      databaseMock.refreshToken.findUnique.mockResolvedValue(
        tokenRecord
      );

      expect(
        await findRefreshTokenById(tokenIdentity)
      ).toEqual(tokenRecord);
    });

    it("should enforce user and family scoped lookup", async () => {
      databaseMock.refreshToken.findUnique.mockResolvedValue(
        tokenRecord
      );

      await findRefreshTokenById(tokenIdentity);

      expect(
        databaseMock.refreshToken.findUnique
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          userId_familyId_id: {
            userId: USER_ID,
            familyId: FAMILY_ID,
            id: TOKEN_ID,
          },
        },
        select: AUTH_REFRESH_TOKEN_SELECT,
      });
    });

    it("should return null when no scoped token exists", async () => {
      databaseMock.refreshToken.findUnique.mockResolvedValue(
        null
      );

      expect(
        await findRefreshTokenById(tokenIdentity)
      ).toBeNull();
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database failure");

      databaseMock.refreshToken.findUnique.mockRejectedValue(
        error
      );

      await expect(
        findRefreshTokenById(tokenIdentity)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // 4. Claim Refresh Token for Rotation
  // ========================================

  describe("claimRefreshTokenForRotation", () => {
    it("should return true when one token is claimed", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 1,
      });

      expect(
        await claimRefreshTokenForRotation(
          claimInput,
          client
        )
      ).toBe(true);
    });

    it("should enforce atomic rotation conditions", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 1,
      });

      await claimRefreshTokenForRotation(
        claimInput,
        client
      );

      expect(
        databaseMock.refreshToken.updateMany
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: TOKEN_ID,
          userId: USER_ID,
          familyId: FAMILY_ID,
          revokedAt: null,
          replacedByTokenId: null,
          expiresAt: {
            gt: CURRENT_TIME,
          },
        },
        data: {
          revokedAt: CURRENT_TIME,
          lastUsedAt: CURRENT_TIME,
          revocationReason:
            AUTH_REVOCATION_REASON.ROTATED,
        },
      });
    });

    it.each([0, 2])(
      "should return false when update count is %i",
      async (count) => {
        databaseMock.refreshToken.updateMany.mockResolvedValue({
          count,
        });

        expect(
          await claimRefreshTokenForRotation(
            claimInput,
            client
          )
        ).toBe(false);
      }
    );

    it("should reject invalid rotation time", async () => {
      await expect(
        claimRefreshTokenForRotation(
          {
            ...claimInput,
            currentTime: INVALID_DATE,
          },
          client
        )
      ).rejects.toMatchObject({
        code: "INVALID_REFRESH_TOKEN_ROTATION_TIME",
      });

      expect(
        databaseMock.refreshToken.updateMany
      ).not.toHaveBeenCalled();
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database failure");

      databaseMock.refreshToken.updateMany.mockRejectedValue(
        error
      );

      await expect(
        claimRefreshTokenForRotation(
          claimInput,
          client
        )
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // 5. Link Replacement Token
  // ========================================

  describe("linkReplacementToken", () => {
    it("should return true when a replacement is linked", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 1,
      });

      expect(
        await linkReplacementToken(
          replacementInput,
          client
        )
      ).toBe(true);
    });

    it("should link only a rotated and unlinked token", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 1,
      });

      await linkReplacementToken(
        replacementInput,
        client
      );

      expect(
        databaseMock.refreshToken.updateMany
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: TOKEN_ID,
          userId: USER_ID,
          familyId: FAMILY_ID,
          revokedAt: {
            not: null,
          },
          revocationReason:
            AUTH_REVOCATION_REASON.ROTATED,
          replacedByTokenId: null,
        },
        data: {
          replacedByTokenId: REPLACEMENT_TOKEN_ID,
        },
      });
    });

    it("should reject self-referencing replacement", async () => {
      await expect(
        linkReplacementToken(
          {
            ...replacementInput,
            replacementTokenId: TOKEN_ID,
          },
          client
        )
      ).rejects.toMatchObject({
        code: "INVALID_REFRESH_TOKEN_REPLACEMENT",
      });

      expect(
        databaseMock.refreshToken.updateMany
      ).not.toHaveBeenCalled();
    });

    it.each([0, 2])(
      "should return false when update count is %i",
      async (count) => {
        databaseMock.refreshToken.updateMany.mockResolvedValue({
          count,
        });

        expect(
          await linkReplacementToken(
            replacementInput,
            client
          )
        ).toBe(false);
      }
    );

    it("should propagate database errors", async () => {
      const error = new Error("Database failure");

      databaseMock.refreshToken.updateMany.mockRejectedValue(
        error
      );

      await expect(
        linkReplacementToken(
          replacementInput,
          client
        )
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // 6. Find Active Session
  // ========================================

  describe("findActiveSession", () => {
    it("should return an active session", async () => {
      databaseMock.refreshToken.findFirst.mockResolvedValue(
        sessionRecord
      );

      expect(
        await findActiveSession(sessionInput)
      ).toEqual(sessionRecord);
    });

    it("should enforce all active session filters", async () => {
      databaseMock.refreshToken.findFirst.mockResolvedValue(
        sessionRecord
      );

      await findActiveSession(sessionInput);

      expect(
        databaseMock.refreshToken.findFirst
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          userId: USER_ID,
          familyId: FAMILY_ID,
          revokedAt: null,
          replacedByTokenId: null,
          expiresAt: {
            gt: CURRENT_TIME,
          },
          user: {
            isActive: true,
          },
        },
        orderBy: [
          {
            createdAt: "desc",
          },
          {
            id: "desc",
          },
        ],
        select: AUTH_SESSION_SELECT,
      });
    });

    it("should return null when no active session exists", async () => {
      databaseMock.refreshToken.findFirst.mockResolvedValue(
        null
      );

      expect(
        await findActiveSession(sessionInput)
      ).toBeNull();
    });

    it("should exclude sensitive fields", async () => {
      databaseMock.refreshToken.findFirst.mockResolvedValue(
        sessionRecord
      );

      const result = await findActiveSession(
        sessionInput
      );

      expect(AUTH_SESSION_SELECT).not.toHaveProperty(
        "tokenHash"
      );

      expect(AUTH_USER_SELECT).not.toHaveProperty(
        "passwordHash"
      );

      expect(result).not.toHaveProperty("tokenHash");

      expect(result?.user).not.toHaveProperty(
        "passwordHash"
      );
    });

    it("should reject invalid session lookup time", async () => {
      await expect(
        findActiveSession({
          ...sessionInput,
          currentTime: INVALID_DATE,
        })
      ).rejects.toMatchObject({
        code: "INVALID_SESSION_LOOKUP_TIME",
      });

      expect(
        databaseMock.refreshToken.findFirst
      ).not.toHaveBeenCalled();
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database failure");

      databaseMock.refreshToken.findFirst.mockRejectedValue(
        error
      );

      await expect(
        findActiveSession(sessionInput)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // 7. Revoke Individual Token
  // ========================================

  describe("revokeRefreshToken", () => {
    it("should revoke an individual token", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 1,
      });

      expect(
        await revokeRefreshToken(revocationInput)
      ).toBe(true);
    });

    it("should preserve existing revocation history", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 1,
      });

      await revokeRefreshToken(revocationInput);

      expect(
        databaseMock.refreshToken.updateMany
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: TOKEN_ID,
          userId: USER_ID,
          familyId: FAMILY_ID,
          revokedAt: null,
        },
        data: {
          revokedAt: CURRENT_TIME,
          revocationReason:
            AUTH_REVOCATION_REASON.LOGOUT,
        },
      });
    });

    it.each([0, 2])(
      "should return false when update count is %i",
      async (count) => {
        databaseMock.refreshToken.updateMany.mockResolvedValue({
          count,
        });

        expect(
          await revokeRefreshToken(revocationInput)
        ).toBe(false);
      }
    );

    it("should propagate database errors", async () => {
      const error = new Error("Database failure");

      databaseMock.refreshToken.updateMany.mockRejectedValue(
        error
      );

      await expect(
        revokeRefreshToken(revocationInput)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // 8. Revoke Token Family
  // ========================================

  describe("revokeTokenFamily", () => {
    const input = {
      ...sessionIdentity,
      revokedAt: CURRENT_TIME,
      reason: AUTH_REVOCATION_REASON.TOKEN_REUSE,
    };

    it("should return the number of revoked tokens", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 3,
      });

      expect(
        await revokeTokenFamily(input)
      ).toBe(3);
    });

    it("should revoke only the specified user and family", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 1,
      });

      await revokeTokenFamily(input);

      expect(
        databaseMock.refreshToken.updateMany
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          userId: USER_ID,
          familyId: FAMILY_ID,
          revokedAt: null,
        },
        data: {
          revokedAt: CURRENT_TIME,
          revocationReason:
            AUTH_REVOCATION_REASON.TOKEN_REUSE,
        },
      });
    });

    it("should return zero for an already revoked family", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 0,
      });

      expect(
        await revokeTokenFamily(input)
      ).toBe(0);
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database failure");

      databaseMock.refreshToken.updateMany.mockRejectedValue(
        error
      );

      await expect(
        revokeTokenFamily(input)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // 9. Revoke All User Sessions
  // ========================================

  describe("revokeAllUserSessions", () => {
    const input = {
      userId: USER_ID,
      revokedAt: CURRENT_TIME,
      reason:
        AUTH_REVOCATION_REASON.PASSWORD_CHANGED,
    };

    it("should return the total number of revoked tokens", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 5,
      });

      expect(
        await revokeAllUserSessions(input)
      ).toBe(5);
    });

    it("should revoke sessions belonging only to the specified user", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 5,
      });

      await revokeAllUserSessions(input);

      expect(
        databaseMock.refreshToken.updateMany
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          userId: USER_ID,
          revokedAt: null,
        },
        data: {
          revokedAt: CURRENT_TIME,
          revocationReason:
            AUTH_REVOCATION_REASON.PASSWORD_CHANGED,
        },
      });
    });

    it("should return zero when no unrevoked tokens exist", async () => {
      databaseMock.refreshToken.updateMany.mockResolvedValue({
        count: 0,
      });

      expect(
        await revokeAllUserSessions(input)
      ).toBe(0);
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database failure");

      databaseMock.refreshToken.updateMany.mockRejectedValue(
        error
      );

      await expect(
        revokeAllUserSessions(input)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // Shared Revocation Validation
  // ========================================

  describe("Revocation input validation", () => {
    const operations = [
      {
        name: "revokeRefreshToken",
        execute: (
          revokedAt: Date,
          reason: AuthRevocationReason
        ) =>
          revokeRefreshToken({
            ...tokenIdentity,
            revokedAt,
            reason,
          }),
      },
      {
        name: "revokeTokenFamily",
        execute: (
          revokedAt: Date,
          reason: AuthRevocationReason
        ) =>
          revokeTokenFamily({
            ...sessionIdentity,
            revokedAt,
            reason,
          }),
      },
      {
        name: "revokeAllUserSessions",
        execute: (
          revokedAt: Date,
          reason: AuthRevocationReason
        ) =>
          revokeAllUserSessions({
            userId: USER_ID,
            revokedAt,
            reason,
          }),
      },
    ];

    describe.each(operations)("$name", ({ execute }) => {
      it("should reject invalid revocation time", async () => {
        await expect(
          execute(
            INVALID_DATE,
            AUTH_REVOCATION_REASON.LOGOUT
          )
        ).rejects.toMatchObject({
          code: "INVALID_REFRESH_TOKEN_REVOCATION_TIME",
        });

        expect(
          databaseMock.refreshToken.updateMany
        ).not.toHaveBeenCalled();
      });

      it("should reject a non-Date revocation time", async () => {
        await expect(
          execute(
            "invalid" as unknown as Date,
            AUTH_REVOCATION_REASON.LOGOUT
          )
        ).rejects.toMatchObject({
          code: "INVALID_REFRESH_TOKEN_REVOCATION_TIME",
        });

        expect(
          databaseMock.refreshToken.updateMany
        ).not.toHaveBeenCalled();
      });

      it("should reject an unknown revocation reason", async () => {
        await expect(
          execute(
            CURRENT_TIME,
            "UNKNOWN" as AuthRevocationReason
          )
        ).rejects.toMatchObject({
          code: "INVALID_REFRESH_TOKEN_REVOCATION_REASON",
        });

        expect(
          databaseMock.refreshToken.updateMany
        ).not.toHaveBeenCalled();
      });

      it("should reject ROTATED as a general revocation reason", async () => {
        await expect(
          execute(
            CURRENT_TIME,
            AUTH_REVOCATION_REASON.ROTATED
          )
        ).rejects.toMatchObject({
          code: "INVALID_REFRESH_TOKEN_REVOCATION_REASON",
        });

        expect(
          databaseMock.refreshToken.updateMany
        ).not.toHaveBeenCalled();
      });

      it.each([
        AUTH_REVOCATION_REASON.LOGOUT,
        AUTH_REVOCATION_REASON.TOKEN_REUSE,
        AUTH_REVOCATION_REASON.PASSWORD_CHANGED,
        AUTH_REVOCATION_REASON.ACCOUNT_DISABLED,
        AUTH_REVOCATION_REASON.ADMIN_REVOKED,
      ])("should accept revocation reason %s", async (reason) => {
        databaseMock.refreshToken.updateMany.mockResolvedValue({
          count: 1,
        });

        await execute(CURRENT_TIME, reason);

        expect(
          databaseMock.refreshToken.updateMany
        ).toHaveBeenCalledWith(
          expect.objectContaining({
            data: {
              revokedAt: CURRENT_TIME,
              revocationReason: reason,
            },
          })
        );
      });
    });
  });

  // ========================================
  // Injected Transaction Client
  // ========================================

  describe("Injected repository client", () => {
    function createTransactionMock() {
      const transactionMock = {
        refreshToken: {
          create: vi.fn().mockResolvedValue(tokenRecord),
          findUnique: vi.fn().mockResolvedValue(tokenRecord),
          findFirst: vi.fn().mockResolvedValue(sessionRecord),
          updateMany: vi.fn().mockResolvedValue({
            count: 1,
          }),
        },
      };

      return {
        transactionMock,
        transaction:
          transactionMock as unknown as AuthRepositoryClient,
      };
    }

    it("should use the injected client for token creation", async () => {
      const { transactionMock, transaction } =
        createTransactionMock();

      await createRefreshToken(
        createInput,
        transaction
      );

      expect(
        transactionMock.refreshToken.create
      ).toHaveBeenCalledOnce();

      expect(
        databaseMock.refreshToken.create
      ).not.toHaveBeenCalled();
    });

    it("should use the injected client for hash lookup", async () => {
      const { transactionMock, transaction } =
        createTransactionMock();

      await findRefreshTokenByHash(
        TOKEN_HASH,
        transaction
      );

      expect(
        transactionMock.refreshToken.findUnique
      ).toHaveBeenCalledOnce();

      expect(
        databaseMock.refreshToken.findUnique
      ).not.toHaveBeenCalled();
    });

    it("should use the injected client for ID lookup", async () => {
      const { transactionMock, transaction } =
        createTransactionMock();

      await findRefreshTokenById(
        tokenIdentity,
        transaction
      );

      expect(
        transactionMock.refreshToken.findUnique
      ).toHaveBeenCalledOnce();

      expect(
        databaseMock.refreshToken.findUnique
      ).not.toHaveBeenCalled();
    });

    it("should use the injected client for rotation claims", async () => {
      const { transactionMock, transaction } =
        createTransactionMock();

      await claimRefreshTokenForRotation(
        claimInput,
        transaction
      );

      expect(
        transactionMock.refreshToken.updateMany
      ).toHaveBeenCalledOnce();

      expect(
        databaseMock.refreshToken.updateMany
      ).not.toHaveBeenCalled();
    });

    it("should use the injected client for replacement linking", async () => {
      const { transactionMock, transaction } =
        createTransactionMock();

      await linkReplacementToken(
        replacementInput,
        transaction
      );

      expect(
        transactionMock.refreshToken.updateMany
      ).toHaveBeenCalledOnce();

      expect(
        databaseMock.refreshToken.updateMany
      ).not.toHaveBeenCalled();
    });

    it("should use the injected client for active session lookup", async () => {
      const { transactionMock, transaction } =
        createTransactionMock();

      await findActiveSession(
        sessionInput,
        transaction
      );

      expect(
        transactionMock.refreshToken.findFirst
      ).toHaveBeenCalledOnce();

      expect(
        databaseMock.refreshToken.findFirst
      ).not.toHaveBeenCalled();
    });

    it("should use the injected client for individual revocation", async () => {
      const { transactionMock, transaction } =
        createTransactionMock();

      await revokeRefreshToken(
        revocationInput,
        transaction
      );

      expect(
        transactionMock.refreshToken.updateMany
      ).toHaveBeenCalledOnce();

      expect(
        databaseMock.refreshToken.updateMany
      ).not.toHaveBeenCalled();
    });

    it("should use the injected client for family revocation", async () => {
      const { transactionMock, transaction } =
        createTransactionMock();

      await revokeTokenFamily(
        {
          ...sessionIdentity,
          revokedAt: CURRENT_TIME,
          reason: AUTH_REVOCATION_REASON.LOGOUT,
        },
        transaction
      );

      expect(
        transactionMock.refreshToken.updateMany
      ).toHaveBeenCalledOnce();

      expect(
        databaseMock.refreshToken.updateMany
      ).not.toHaveBeenCalled();
    });

    it("should use the injected client for all-session revocation", async () => {
      const { transactionMock, transaction } =
        createTransactionMock();

      await revokeAllUserSessions(
        {
          userId: USER_ID,
          revokedAt: CURRENT_TIME,
          reason:
            AUTH_REVOCATION_REASON.PASSWORD_CHANGED,
        },
        transaction
      );

      expect(
        transactionMock.refreshToken.updateMany
      ).toHaveBeenCalledOnce();

      expect(
        databaseMock.refreshToken.updateMany
      ).not.toHaveBeenCalled();
    });
  });

  // ========================================
  // Field Selection and Constants
  // ========================================

  describe("Repository field selection and constants", () => {
    it("should select the expected refresh token fields", () => {
      expect(AUTH_REFRESH_TOKEN_SELECT).toEqual({
        id: true,
        userId: true,
        familyId: true,
        tokenHash: true,
        replacedByTokenId: true,
        expiresAt: true,
        revokedAt: true,
        lastUsedAt: true,
        revocationReason: true,
        createdAt: true,
      });
    });

    it("should select only safe session fields", () => {
      expect(AUTH_SESSION_SELECT).toEqual({
        id: true,
        userId: true,
        familyId: true,
        expiresAt: true,
        revokedAt: true,
        user: {
          select: AUTH_USER_SELECT,
        },
      });
    });

    it("should keep revocation reasons immutable", () => {
      expect(
        Object.isFrozen(AUTH_REVOCATION_REASON)
      ).toBe(true);
    });

    it("should define all expected revocation reasons", () => {
      expect(AUTH_REVOCATION_REASON).toEqual({
        ROTATED: "ROTATED",
        LOGOUT: "LOGOUT",
        TOKEN_REUSE: "TOKEN_REUSE",
        PASSWORD_CHANGED: "PASSWORD_CHANGED",
        ACCOUNT_DISABLED: "ACCOUNT_DISABLED",
        ADMIN_REVOKED: "ADMIN_REVOKED",
      });
    });
  });
});