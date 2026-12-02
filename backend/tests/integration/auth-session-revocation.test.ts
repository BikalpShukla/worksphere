import { randomUUID } from "node:crypto";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  prisma,
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

import {
  createAuthUserFixture,
  createAuthTokenFixture,
  withAuthTestFixture,
  withCommittedAuthFixture,
} from "./helpers/auth-fixtures.helper";

import type {
  AuthFixture,
} from "./helpers/auth-fixtures.helper";

import type {
  Prisma,
} from "../../src/generated/prisma/client";

import {
  findActiveSession,
  findRefreshTokenById,
  findRefreshTokenByHash,
  createRefreshToken,
  claimRefreshTokenForRotation,
  linkReplacementToken,
  revokeRefreshToken,
  revokeTokenFamily,
  revokeAllUserSessions,
} from "../../src/modules/auth/repositories/refresh-token.repository";

import {
  AUTH_REVOCATION_REASON,
} from "../../src/modules/auth/types/auth-repository.types";

import {
  generateRefreshToken,
} from "../../src/modules/auth/utils/refresh-token.util";

import {
  withUserAuthTransaction,
} from "../../src/modules/auth/utils/auth-transaction.util";

import {
  AppError,
} from "../../src/errors/AppError";

// ==========================================
// 1. Reusable Session Test Helpers
// ==========================================

function getSessionIdentity(
  fixture: AuthFixture
) {
  return {
    userId: fixture.user.id,
    familyId: fixture.familyId,
  };
}

function getTokenIdentity(
  fixture: AuthFixture
) {
  return {
    ...getSessionIdentity(fixture),
    tokenId: fixture.token.id,
  };
}

async function getActiveSession(
  fixture: AuthFixture,
  client: Prisma.TransactionClient = prisma,
  currentTime: Date = new Date()
) {
  return findActiveSession(
    {
      ...getSessionIdentity(fixture),
      currentTime,
    },
    client
  );
}

// Test-only rotation orchestration.

async function rotateFixtureToken(
  tx: Prisma.TransactionClient,
  fixture: AuthFixture
) {
  const claimed =
    await claimRefreshTokenForRotation(
      {
        ...getTokenIdentity(fixture),
        currentTime: new Date(),
      },
      tx
    );

  if (!claimed) {
    throw new Error(
      "Unable to claim fixture token."
    );
  }

  const generated =
    generateRefreshToken(
      fixture.expiresAt
    );

  const replacement =
    await createRefreshToken(
      {
        ...getSessionIdentity(fixture),
        tokenHash: generated.tokenHash,
        expiresAt: generated.expiresAt,
      },
      tx
    );

  const linked =
    await linkReplacementToken(
      {
        ...getTokenIdentity(fixture),
        replacementTokenId:
          replacement.id,
      },
      tx
    );

  if (!linked) {
    throw new Error(
      "Unable to link fixture replacement."
    );
  }

  return replacement;
}

// ==========================================
// 2. Session Revocation Integration Tests
// ==========================================

describe(
  "PostgreSQL Authentication Session Revocation Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ======================================
    // 3. Find Active Session
    // ======================================

    describe("findActiveSession", () => {
      it("should retrieve an active session", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const session =
              await getActiveSession(
                fixture,
                tx
              );

            expect(session?.id).toBe(
              fixture.token.id
            );

            expect(session?.userId).toBe(
              fixture.user.id
            );

            expect(session?.familyId).toBe(
              fixture.familyId
            );

            expect(
              session?.user.isActive
            ).toBe(true);
          }
        );
      });

      it("should exclude revoked sessions", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await revokeRefreshToken(
                {
                  ...getTokenIdentity(fixture),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(true);

            expect(
              await getActiveSession(
                fixture,
                tx
              )
            ).toBeNull();
          }
        );
      });

      it("should exclude sessions at the exact expiration boundary", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await getActiveSession(
                fixture,
                tx,
                fixture.expiresAt
              )
            ).toBeNull();
          }
        );
      });

      it("should exclude sessions belonging to inactive users", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await getActiveSession(
                fixture,
                tx
              )
            ).toBeNull();
          },
          {
            isActive: false,
          }
        );
      });

      it("should return null for an unknown session family", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const session =
              await findActiveSession(
                {
                  userId: fixture.user.id,
                  familyId: randomUUID(),
                  currentTime: new Date(),
                },
                tx
              );

            expect(session).toBeNull();
          }
        );
      });

      it("should prevent cross-user session lookup", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const otherUser =
              await createAuthUserFixture(tx);

            const session =
              await findActiveSession(
                {
                  userId: otherUser.user.id,
                  familyId: fixture.familyId,
                  currentTime: new Date(),
                },
                tx
              );

            expect(session).toBeNull();
          }
        );
      });

      it("should return the replacement after token rotation", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const replacement =
              await rotateFixtureToken(
                tx,
                fixture
              );

            const session =
              await getActiveSession(
                fixture,
                tx
              );

            expect(session?.id).toBe(
              replacement.id
            );

            expect(session?.id).not.toBe(
              fixture.token.id
            );
          }
        );
      });

      it("should exclude sensitive authentication fields", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const session =
              await getActiveSession(
                fixture,
                tx
              );

            expect(session).not.toBeNull();

            expect(session).not.toHaveProperty(
              "tokenHash"
            );

            expect(session).not.toHaveProperty(
              "refreshToken"
            );

            expect(
              session?.user
            ).not.toHaveProperty(
              "passwordHash"
            );
          }
        );
      });
    });

    // ======================================
    // 4. Revoke Individual Refresh Token
    // ======================================

    describe("revokeRefreshToken", () => {
      it("should revoke an active refresh token", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const revokedAt = new Date();

            const result =
              await revokeRefreshToken(
                {
                  ...getTokenIdentity(fixture),
                  revokedAt,
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              );

            expect(result).toBe(true);

            const stored =
              await findRefreshTokenById(
                getTokenIdentity(fixture),
                tx
              );

            expect(stored?.revokedAt).toEqual(
              revokedAt
            );

            expect(
              stored?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.LOGOUT
            );
          }
        );
      });

      it("should make repeated revocation idempotent", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const input = {
              ...getTokenIdentity(fixture),
              revokedAt: new Date(),
              reason:
                AUTH_REVOCATION_REASON.LOGOUT,
            };

            expect(
              await revokeRefreshToken(
                input,
                tx
              )
            ).toBe(true);

            expect(
              await revokeRefreshToken(
                input,
                tx
              )
            ).toBe(false);
          }
        );
      });

      it("should preserve the original revocation reason", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const revokedAt = new Date();

            expect(
              await revokeRefreshToken(
                {
                  ...getTokenIdentity(fixture),
                  revokedAt,
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(true);

            expect(
              await revokeRefreshToken(
                {
                  ...getTokenIdentity(fixture),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.ADMIN_REVOKED,
                },
                tx
              )
            ).toBe(false);

            const stored =
              await findRefreshTokenById(
                getTokenIdentity(fixture),
                tx
              );

            expect(
              stored?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.LOGOUT
            );

            expect(stored?.revokedAt).toEqual(
              revokedAt
            );
          }
        );
      });

      it("should reject revocation with an incorrect user ID", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const otherUser =
              await createAuthUserFixture(tx);

            expect(
              await revokeRefreshToken(
                {
                  ...getTokenIdentity(fixture),
                  userId: otherUser.user.id,
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(false);

            expect(
              await getActiveSession(
                fixture,
                tx
              )
            ).not.toBeNull();
          }
        );
      });

      it("should reject revocation with an incorrect family ID", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await revokeRefreshToken(
                {
                  ...getTokenIdentity(fixture),
                  familyId: randomUUID(),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(false);

            expect(
              await getActiveSession(
                fixture,
                tx
              )
            ).not.toBeNull();
          }
        );
      });

      it("should reject a nonexistent token ID", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await revokeRefreshToken(
                {
                  ...getTokenIdentity(fixture),
                  tokenId: randomUUID(),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(false);
          }
        );
      });
    });

    // ======================================
    // 5. Revoke Token Family
    // ======================================

    describe("revokeTokenFamily", () => {
      it("should revoke all unrevoked tokens in the selected family", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            await createAuthTokenFixture(
              tx,
              fixture.user.id,
              {
                familyId: fixture.familyId,
              }
            );

            const count =
              await revokeTokenFamily(
                {
                  ...getSessionIdentity(fixture),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              );

            expect(count).toBe(2);

            expect(
              await getActiveSession(
                fixture,
                tx
              )
            ).toBeNull();
          }
        );
      });

      it("should preserve other session families of the same user", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const otherToken =
              await createAuthTokenFixture(
                tx,
                fixture.user.id
              );

            expect(
              await revokeTokenFamily(
                {
                  ...getSessionIdentity(fixture),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(1);

            const otherSession =
              await findActiveSession(
                {
                  userId: fixture.user.id,
                  familyId:
                    otherToken.familyId,
                  currentTime: new Date(),
                },
                tx
              );

            expect(otherSession?.id).toBe(
              otherToken.token.id
            );
          }
        );
      });

      it("should preserve another user's tokens even with the same family ID", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const otherUser =
              await createAuthUserFixture(tx);

            const otherToken =
              await createAuthTokenFixture(
                tx,
                otherUser.user.id,
                {
                  familyId: fixture.familyId,
                }
              );

            expect(
              await revokeTokenFamily(
                {
                  ...getSessionIdentity(fixture),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(1);

            const otherSession =
              await findActiveSession(
                {
                  userId: otherUser.user.id,
                  familyId: fixture.familyId,
                  currentTime: new Date(),
                },
                tx
              );

            expect(otherSession?.id).toBe(
              otherToken.token.id
            );
          }
        );
      });

      it("should preserve historical rotation information", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const replacement =
              await rotateFixtureToken(
                tx,
                fixture
              );

            expect(
              await revokeTokenFamily(
                {
                  ...getSessionIdentity(fixture),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.TOKEN_REUSE,
                },
                tx
              )
            ).toBe(1);

            const original =
              await findRefreshTokenById(
                getTokenIdentity(fixture),
                tx
              );

            expect(
              original?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );

            expect(
              original?.replacedByTokenId
            ).toBe(replacement.id);

            const storedReplacement =
              await findRefreshTokenById(
                {
                  ...getSessionIdentity(fixture),
                  tokenId: replacement.id,
                },
                tx
              );

            expect(
              storedReplacement?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.TOKEN_REUSE
            );

            expect(
              await getActiveSession(
                fixture,
                tx
              )
            ).toBeNull();
          }
        );
      });

      it("should make repeated family revocation idempotent", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const input = {
              ...getSessionIdentity(fixture),
              revokedAt: new Date(),
              reason:
                AUTH_REVOCATION_REASON.LOGOUT,
            };

            expect(
              await revokeTokenFamily(
                input,
                tx
              )
            ).toBe(1);

            expect(
              await revokeTokenFamily(
                input,
                tx
              )
            ).toBe(0);
          }
        );
      });

      it("should return zero for an unknown token family", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await revokeTokenFamily(
                {
                  userId: fixture.user.id,
                  familyId: randomUUID(),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(0);

            expect(
              await getActiveSession(
                fixture,
                tx
              )
            ).not.toBeNull();
          }
        );
      });
    });

    // ======================================
    // 6. Revoke All User Sessions
    // ======================================

    describe("revokeAllUserSessions", () => {
      it("should revoke all session families belonging to a user", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            await createAuthTokenFixture(
              tx,
              fixture.user.id
            );

            await createAuthTokenFixture(
              tx,
              fixture.user.id
            );

            const count =
              await revokeAllUserSessions(
                {
                  userId: fixture.user.id,
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              );

            expect(count).toBe(3);

            expect(
              await tx.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                  revokedAt: null,
                },
              })
            ).toBe(0);
          }
        );
      });

      it("should preserve sessions belonging to other users", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const otherUser =
              await createAuthUserFixture(tx);

            const otherToken =
              await createAuthTokenFixture(
                tx,
                otherUser.user.id
              );

            expect(
              await revokeAllUserSessions(
                {
                  userId: fixture.user.id,
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(1);

            const session =
              await findActiveSession(
                {
                  userId: otherUser.user.id,
                  familyId:
                    otherToken.familyId,
                  currentTime: new Date(),
                },
                tx
              );

            expect(session?.id).toBe(
              otherToken.token.id
            );
          }
        );
      });

      it("should preserve previously revoked token history", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            await rotateFixtureToken(
              tx,
              fixture
            );

            await createAuthTokenFixture(
              tx,
              fixture.user.id
            );

            expect(
              await revokeAllUserSessions(
                {
                  userId: fixture.user.id,
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.PASSWORD_CHANGED,
                },
                tx
              )
            ).toBe(2);

            const original =
              await findRefreshTokenById(
                getTokenIdentity(fixture),
                tx
              );

            expect(
              original?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );
          }
        );
      });

      it("should make repeated user session revocation idempotent", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const input = {
              userId: fixture.user.id,
              revokedAt: new Date(),
              reason:
                AUTH_REVOCATION_REASON.LOGOUT,
            };

            expect(
              await revokeAllUserSessions(
                input,
                tx
              )
            ).toBe(1);

            expect(
              await revokeAllUserSessions(
                input,
                tx
              )
            ).toBe(0);
          }
        );
      });

      it("should return zero for a nonexistent user", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await revokeAllUserSessions(
                {
                  userId: randomUUID(),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(0);

            expect(
              await getActiveSession(
                fixture,
                tx
              )
            ).not.toBeNull();
          }
        );
      });

      it("should revoke sessions of a disabled account", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await revokeAllUserSessions(
                {
                  userId: fixture.user.id,
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.ACCOUNT_DISABLED,
                },
                tx
              )
            ).toBe(1);

            const stored =
              await findRefreshTokenById(
                getTokenIdentity(fixture),
                tx
              );

            expect(
              stored?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ACCOUNT_DISABLED
            );

            expect(stored?.revokedAt).toBeInstanceOf(
              Date
            );
          },
          {
            isActive: false,
          }
        );
      });
    });

    // ======================================
    // 7. Token Reuse Revocation Persistence
    // ======================================

    describe("Token Reuse Revocation Persistence", () => {
      it("should commit family revocation before reporting token reuse", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const replacement =
              await withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  return rotateFixtureToken(
                    tx,
                    fixture
                  );
                }
              );

            // Test-only simulation of the future
            // authentication service reuse flow.

            async function simulateTokenReuse() {
              const result =
                await withUserAuthTransaction(
                  fixture.user.id,
                  async (tx) => {
                    const original =
                      await findRefreshTokenByHash(
                        fixture.tokenHash,
                        tx
                      );

                    if (
                      original?.revocationReason !==
                      AUTH_REVOCATION_REASON.ROTATED
                    ) {
                      throw new Error(
                        "Expected a rotated token."
                      );
                    }

                    const revokedCount =
                      await revokeTokenFamily(
                        {
                          ...getSessionIdentity(fixture),
                          revokedAt: new Date(),
                          reason:
                            AUTH_REVOCATION_REASON.TOKEN_REUSE,
                        },
                        tx
                      );

                    // Return instead of throwing
                    // so revocation can commit.

                    return {
                      reused: true,
                      revokedCount,
                    };
                  }
                );

              if (result.reused) {
                expect(
                  result.revokedCount
                ).toBe(1);

                // Throw only after commit.

                throw new AppError(
                  "Refresh token reuse detected",
                  401,
                  "REFRESH_TOKEN_REUSE_DETECTED"
                );
              }
            }

            await expect(
              simulateTokenReuse()
            ).rejects.toMatchObject({
              statusCode: 401,
              code:
                "REFRESH_TOKEN_REUSE_DETECTED",
            });

            const storedReplacement =
              await findRefreshTokenById({
                ...getSessionIdentity(fixture),
                tokenId: replacement.id,
              });

            expect(
              storedReplacement?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.TOKEN_REUSE
            );

            expect(
              storedReplacement?.revokedAt
            ).toBeInstanceOf(Date);

            expect(
              await getActiveSession(fixture)
            ).toBeNull();
          }
        );
      });

      it("should preserve unrelated sessions after reuse revocation", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const otherToken =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            await withUserAuthTransaction(
              fixture.user.id,
              async (tx) => {
                await rotateFixtureToken(
                  tx,
                  fixture
                );
              }
            );

            await withUserAuthTransaction(
              fixture.user.id,
              async (tx) => {
                const original =
                  await findRefreshTokenByHash(
                    fixture.tokenHash,
                    tx
                  );

                expect(
                  original?.revocationReason
                ).toBe(
                  AUTH_REVOCATION_REASON.ROTATED
                );

                expect(
                  await revokeTokenFamily(
                    {
                      ...getSessionIdentity(fixture),
                      revokedAt: new Date(),
                      reason:
                        AUTH_REVOCATION_REASON.TOKEN_REUSE,
                    },
                    tx
                  )
                ).toBe(1);
              }
            );

            expect(
              await getActiveSession(fixture)
            ).toBeNull();

            const otherSession =
              await findActiveSession({
                userId: fixture.user.id,
                familyId:
                  otherToken.familyId,
                currentTime: new Date(),
              });

            expect(otherSession?.id).toBe(
              otherToken.token.id
            );
          }
        );
      });
    });
  }
);