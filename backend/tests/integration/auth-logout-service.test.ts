import { randomUUID } from "node:crypto";

import {
  beforeAll,
  afterAll,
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
  withCommittedAuthUserFixture,
} from "./helpers/auth-service-fixtures.helper";

import {
  withCommittedAuthFixture,
  createAuthTokenFixture,
} from "./helpers/auth-fixtures.helper";

import {
  login,
} from "../../src/modules/auth/services/session.service";

import {
  refresh,
} from "../../src/modules/auth/services/refresh.service";

import {
  logout,
  logoutAll,
} from "../../src/modules/auth/services/logout.service";

import {
  initializeCredentialVerification,
} from "../../src/modules/auth/services/credential.service";

import {
  hashRefreshToken,
  generateRefreshToken,
} from "../../src/modules/auth/utils/refresh-token.util";

import {
  findActiveSession,
} from "../../src/modules/auth/repositories/refresh-token.repository";

import {
  AUTH_REVOCATION_REASON,
} from "../../src/modules/auth/types/auth-repository.types";

// ==========================================
// 1. Test Configuration
// ==========================================

const INVALID_AUTHENTICATION_ERROR = {
  statusCode: 401,
  code: "INVALID_AUTHENTICATION_CREDENTIALS",
};

const INVALID_REFRESH_ERROR = {
  statusCode: 401,
  code: "INVALID_REFRESH_TOKEN",
};

// ==========================================
// 2. Database Lookup Helpers
// ==========================================

async function getStoredToken(
  refreshToken: string
) {
  return prisma.refreshToken.findUniqueOrThrow({
    where: {
      tokenHash: hashRefreshToken(refreshToken),
    },
  });
}

async function getUserTokens(
  userId: string
) {
  return prisma.refreshToken.findMany({
    where: {
      userId,
    },
    orderBy: {
      id: "asc",
    },
  });
}

async function getFamilyTokens(
  userId: string,
  familyId: string
) {
  return prisma.refreshToken.findMany({
    where: {
      userId,
      familyId,
    },
    orderBy: {
      id: "asc",
    },
  });
}

async function getActiveSession(
  userId: string,
  familyId: string
) {
  return findActiveSession({
    userId,
    familyId,
    currentTime: new Date(),
  });
}

// ==========================================
// 3. Integration Test Suite
// ==========================================

describe(
  "Authentication Logout Service Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();

      await initializeCredentialVerification();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ==========================================
    // 4. Current Session Logout
    // ==========================================

    describe("Current session logout", () => {
      it("should revoke a session created by the production login service", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const session = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const result = await logout({
              userId: fixture.user.id,
              sessionId: session.sessionId,
            });

            expect(result).toEqual({
              revokedSessions: 1,
            });

            const stored = await getStoredToken(
              session.tokens.refreshToken
            );

            expect(stored.revokedAt).toBeInstanceOf(
              Date
            );

            expect(stored.revocationReason).toBe(
              AUTH_REVOCATION_REASON.LOGOUT
            );
          }
        );
      });

      it("should reject refresh requests after successful logout", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await logout({
              userId: fixture.user.id,
              sessionId: fixture.familyId,
            });

            const before = await getFamilyTokens(
              fixture.user.id,
              fixture.familyId
            );

            await expect(
              refresh({
                refreshToken: fixture.refreshToken,
              })
            ).rejects.toMatchObject(
              INVALID_REFRESH_ERROR
            );

            const after = await getFamilyTokens(
              fixture.user.id,
              fixture.familyId
            );

            expect(after).toEqual(before);
          }
        );
      });

      it("should remove the logged-out session from active session lookup", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            expect(
              await getActiveSession(
                fixture.user.id,
                fixture.familyId
              )
            ).not.toBeNull();

            await logout({
              userId: fixture.user.id,
              sessionId: fixture.familyId,
            });

            expect(
              await getActiveSession(
                fixture.user.id,
                fixture.familyId
              )
            ).toBeNull();
          }
        );
      });

      it("should revoke the latest replacement token after refresh rotation", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const rotated = await refresh({
              refreshToken: fixture.refreshToken,
            });

            const result = await logout({
              userId: fixture.user.id,
              sessionId: rotated.sessionId,
            });

            expect(result).toEqual({
              revokedSessions: 1,
            });

            const replacement =
              await getStoredToken(
                rotated.tokens.refreshToken
              );

            expect(
              replacement.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.LOGOUT
            );

            expect(
              replacement.revokedAt
            ).not.toBeNull();

            await expect(
              refresh({
                refreshToken:
                  rotated.tokens.refreshToken,
              })
            ).rejects.toMatchObject(
              INVALID_REFRESH_ERROR
            );
          }
        );
      });

      it("should count multiple unrevoked token records in one family as one session", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await createAuthTokenFixture(
              prisma,
              fixture.user.id,
              {
                familyId: fixture.familyId,
              }
            );

            const result = await logout({
              userId: fixture.user.id,
              sessionId: fixture.familyId,
            });

            expect(result).toEqual({
              revokedSessions: 1,
            });

            const tokens = await getFamilyTokens(
              fixture.user.id,
              fixture.familyId
            );

            expect(tokens).toHaveLength(2);

            for (const token of tokens) {
              expect(token.revokedAt).not.toBeNull();

              expect(token.revocationReason).toBe(
                AUTH_REVOCATION_REASON.LOGOUT
              );
            }
          }
        );
      });
    });

    // ==========================================
    // 5. Logout From All Sessions
    // ==========================================

    describe("Logout from all sessions", () => {
      it("should revoke three independent sessions created through login", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const credentials = {
              email: fixture.user.email,
              password: fixture.password,
            };

            const first = await login(credentials);

            const second = await login(credentials);

            const third = await login(credentials);

            expect(
              new Set([
                first.sessionId,
                second.sessionId,
                third.sessionId,
              ]).size
            ).toBe(3);

            const result = await logoutAll({
              userId: fixture.user.id,
            });

            expect(result).toEqual({
              revokedSessions: 3,
            });

            const tokens = await getUserTokens(
              fixture.user.id
            );

            expect(tokens).toHaveLength(3);

            for (const token of tokens) {
              expect(token.revokedAt).not.toBeNull();

              expect(token.revocationReason).toBe(
                AUTH_REVOCATION_REASON.LOGOUT
              );
            }
          }
        );
      });

      it("should reject refresh requests from every revoked session", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const second =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            const third =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            await logoutAll({
              userId: fixture.user.id,
            });

            for (const refreshToken of [
              fixture.refreshToken,
              second.refreshToken,
              third.refreshToken,
            ]) {
              await expect(
                refresh({
                  refreshToken,
                })
              ).rejects.toMatchObject(
                INVALID_REFRESH_ERROR
              );
            }

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                  revokedAt: null,
                },
              })
            ).toBe(0);
          }
        );
      });

      it("should count distinct session families instead of token records", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await createAuthTokenFixture(
              prisma,
              fixture.user.id,
              {
                familyId: fixture.familyId,
              }
            );

            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            const result = await logoutAll({
              userId: fixture.user.id,
            });

            expect(result).toEqual({
              revokedSessions: 2,
            });

            const tokens = await getUserTokens(
              fixture.user.id
            );

            expect(tokens).toHaveLength(3);

            expect(
              tokens.every(
                (token) => token.revokedAt !== null
              )
            ).toBe(true);
          }
        );
      });

      it("should exclude previously revoked session families from the logout count", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            await logout({
              userId: fixture.user.id,
              sessionId: fixture.familyId,
            });

            const original =
              await getStoredToken(
                fixture.refreshToken
              );

            const result = await logoutAll({
              userId: fixture.user.id,
            });

            expect(result).toEqual({
              revokedSessions: 1,
            });

            expect(
              await getStoredToken(
                fixture.refreshToken
              )
            ).toEqual(original);
          }
        );
      });

      it("should return zero when the user has no sessions", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await logoutAll({
              userId: fixture.user.id,
            });

            expect(result).toEqual({
              revokedSessions: 0,
            });

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(0);
          }
        );
      });
    });

    // ==========================================
    // 6. Session and User Isolation
    // ==========================================

    describe("Session and user isolation", () => {
      it("should preserve another session belonging to the same user", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const other =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            const before =
              await getStoredToken(
                other.refreshToken
              );

            await logout({
              userId: fixture.user.id,
              sessionId: fixture.familyId,
            });

            expect(
              await getStoredToken(
                other.refreshToken
              )
            ).toEqual(before);

            const rotated = await refresh({
              refreshToken: other.refreshToken,
            });

            expect(rotated.sessionId).toBe(
              other.familyId
            );
          }
        );
      });

      it("should not revoke another user's session using its family identifier", async () => {
        await withCommittedAuthFixture(
          async (first) => {
            await withCommittedAuthFixture(
              async (second) => {
                const before =
                  await getUserTokens(
                    second.user.id
                  );

                const result = await logout({
                  userId: first.user.id,
                  sessionId: second.familyId,
                });

                expect(result).toEqual({
                  revokedSessions: 0,
                });

                expect(
                  await getUserTokens(
                    second.user.id
                  )
                ).toEqual(before);

                expect(
                  await getActiveSession(
                    second.user.id,
                    second.familyId
                  )
                ).not.toBeNull();
              }
            );
          }
        );
      });

      it("should preserve all sessions belonging to another user during logout all", async () => {
        await withCommittedAuthFixture(
          async (first) => {
            await withCommittedAuthFixture(
              async (second) => {
                await createAuthTokenFixture(
                  prisma,
                  second.user.id
                );

                const before =
                  await getUserTokens(
                    second.user.id
                  );

                expect(
                  await logoutAll({
                    userId: first.user.id,
                  })
                ).toEqual({
                  revokedSessions: 1,
                });

                expect(
                  await getUserTokens(
                    second.user.id
                  )
                ).toEqual(before);

                expect(
                  await getActiveSession(
                    second.user.id,
                    second.familyId
                  )
                ).not.toBeNull();
              }
            );
          }
        );
      });

      it("should isolate users even when their session family identifiers match", async () => {
        await withCommittedAuthFixture(
          async (first) => {
            await withCommittedAuthUserFixture(
              async (second) => {
                const other =
                  await createAuthTokenFixture(
                    prisma,
                    second.user.id,
                    {
                      familyId: first.familyId,
                    }
                  );

                const before =
                  await getStoredToken(
                    other.refreshToken
                  );

                await logout({
                  userId: first.user.id,
                  sessionId: first.familyId,
                });

                expect(
                  await getStoredToken(
                    other.refreshToken
                  )
                ).toEqual(before);

                expect(
                  await getActiveSession(
                    second.user.id,
                    first.familyId
                  )
                ).not.toBeNull();
              }
            );
          }
        );
      });

      it("should reject logout operations for a nonexistent user", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const unknownUserId = randomUUID();

            const before =
              await getUserTokens(
                fixture.user.id
              );

            await expect(
              logout({
                userId: unknownUserId,
                sessionId: fixture.familyId,
              })
            ).rejects.toMatchObject(
              INVALID_AUTHENTICATION_ERROR
            );

            await expect(
              logoutAll({
                userId: unknownUserId,
              })
            ).rejects.toMatchObject(
              INVALID_AUTHENTICATION_ERROR
            );

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);
          }
        );
      });
    });

    // ==========================================
    // 7. Revocation History and Idempotency
    // ==========================================

    describe("Revocation history and idempotency", () => {
      it("should preserve revocation history during repeated current session logout", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const input = {
              userId: fixture.user.id,
              sessionId: fixture.familyId,
            };

            expect(
              await logout(input)
            ).toEqual({
              revokedSessions: 1,
            });

            const before =
              await getFamilyTokens(
                fixture.user.id,
                fixture.familyId
              );

            expect(
              await logout(input)
            ).toEqual({
              revokedSessions: 0,
            });

            expect(
              await getFamilyTokens(
                fixture.user.id,
                fixture.familyId
              )
            ).toEqual(before);
          }
        );
      });

      it("should preserve token history during repeated logout all", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            expect(
              await logoutAll({
                userId: fixture.user.id,
              })
            ).toEqual({
              revokedSessions: 2,
            });

            const before =
              await getUserTokens(
                fixture.user.id
              );

            expect(
              await logoutAll({
                userId: fixture.user.id,
              })
            ).toEqual({
              revokedSessions: 0,
            });

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);
          }
        );
      });

      it("should preserve rotation history and replacement links during logout", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const rotated = await refresh({
              refreshToken: fixture.refreshToken,
            });

            const originalBefore =
              await getStoredToken(
                fixture.refreshToken
              );

            await logout({
              userId: fixture.user.id,
              sessionId: fixture.familyId,
            });

            const originalAfter =
              await getStoredToken(
                fixture.refreshToken
              );

            const replacement =
              await getStoredToken(
                rotated.tokens.refreshToken
              );

            expect(originalAfter).toEqual(
              originalBefore
            );

            expect(
              originalAfter.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );

            expect(
              originalAfter.replacedByTokenId
            ).toBe(replacement.id);

            expect(
              replacement.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.LOGOUT
            );
          }
        );
      });

      it("should revoke expired but previously unrevoked session records", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const generated =
              generateRefreshToken();

            const now = Date.now();

            const expiredToken =
              await prisma.refreshToken.create({
                data: {
                  userId: fixture.user.id,
                  familyId: randomUUID(),
                  tokenHash: generated.tokenHash,

                  createdAt: new Date(
                    now - 120_000
                  ),

                  expiresAt: new Date(
                    now - 60_000
                  ),
                },
              });

            expect(
              await getActiveSession(
                fixture.user.id,
                expiredToken.familyId
              )
            ).toBeNull();

            const result = await logoutAll({
              userId: fixture.user.id,
            });

            expect(result).toEqual({
              revokedSessions: 1,
            });

            const stored =
              await getStoredToken(
                generated.refreshToken
              );

            expect(stored.revokedAt).not.toBeNull();

            expect(stored.revocationReason).toBe(
              AUTH_REVOCATION_REASON.LOGOUT
            );

            expect(stored.expiresAt).toEqual(
              expiredToken.expiresAt
            );
          }
        );
      });

      it("should allow a new independent login after logout all", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const credentials = {
              email: fixture.user.email,
              password: fixture.password,
            };

            const original =
              await login(credentials);

            await logoutAll({
              userId: fixture.user.id,
            });

            const newSession =
              await login(credentials);

            expect(newSession.sessionId).not.toBe(
              original.sessionId
            );

            expect(
              await getActiveSession(
                fixture.user.id,
                original.sessionId
              )
            ).toBeNull();

            expect(
              await getActiveSession(
                fixture.user.id,
                newSession.sessionId
              )
            ).not.toBeNull();

            await expect(
              refresh({
                refreshToken:
                  original.tokens.refreshToken,
              })
            ).rejects.toMatchObject(
              INVALID_REFRESH_ERROR
            );

            const rotated = await refresh({
              refreshToken:
                newSession.tokens.refreshToken,
            });

            expect(rotated.sessionId).toBe(
              newSession.sessionId
            );
          }
        );
      });
    });
  }
);