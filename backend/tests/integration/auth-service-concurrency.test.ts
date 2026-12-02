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
  withCommittedAuthFixture,
  createAuthTokenFixture,
} from "./helpers/auth-fixtures.helper";

import {
  withCommittedAuthUserFixture,
} from "./helpers/auth-service-fixtures.helper";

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
  verifyAccessToken,
} from "../../src/modules/auth/utils/jwt.util";

import {
  hashRefreshToken,
} from "../../src/modules/auth/utils/refresh-token.util";

import {
  findActiveSession,
} from "../../src/modules/auth/repositories/refresh-token.repository";

import {
  AUTH_REVOCATION_REASON,
} from "../../src/modules/auth/types/auth-repository.types";

import type {
  AuthSessionResult,
} from "../../src/modules/auth/types/auth-service.types";

// ==========================================
// 1. Error Configuration
// ==========================================

const INVALID_REFRESH_ERROR = {
  statusCode: 401,
  code: "INVALID_REFRESH_TOKEN",
};

const INVALID_CREDENTIALS_ERROR = {
  statusCode: 401,
  code: "INVALID_AUTHENTICATION_CREDENTIALS",
};

// ==========================================
// 2. Reusable Database Helpers
// ==========================================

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

async function countUnrevokedTokens(
  userId: string
) {
  return prisma.refreshToken.count({
    where: {
      userId,
      revokedAt: null,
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

async function expectActiveSession(
  userId: string,
  familyId: string
) {
  expect(
    await getActiveSession(
      userId,
      familyId
    )
  ).not.toBeNull();
}

async function expectInactiveSession(
  userId: string,
  familyId: string
) {
  expect(
    await getActiveSession(
      userId,
      familyId
    )
  ).toBeNull();
}

async function expectStoredSession(
  session: AuthSessionResult
) {
  const stored =
    await prisma.refreshToken.findUniqueOrThrow({
      where: {
        tokenHash: hashRefreshToken(
          session.tokens.refreshToken
        ),
      },
    });

  expect(stored.userId).toBe(
    session.user.id
  );

  expect(stored.familyId).toBe(
    session.sessionId
  );

  expect(stored.revokedAt).toBeNull();

  expect(stored.replacedByTokenId).toBeNull();

  const decoded = verifyAccessToken(
    session.tokens.accessToken
  );

  expect(decoded.userId).toBe(
    session.user.id
  );

  expect(decoded.sessionId).toBe(
    session.sessionId
  );
}

// Wait for every operation to settle before
// fixture cleanup, even when an operation fails.

async function runConcurrent<T>(
  operations: Promise<T>[]
): Promise<T[]> {
  const results =
    await Promise.allSettled(operations);

  return results.map((result) => {
    if (result.status === "rejected") {
      throw result.reason;
    }

    return result.value;
  });
}

function requireFulfilled<T>(
  result: PromiseSettledResult<T>
): T {
  if (result.status === "rejected") {
    throw result.reason;
  }

  return result.value;
}

function expectValidRefreshOutcome(
  result: PromiseSettledResult<AuthSessionResult>,
  familyId: string
) {
  if (result.status === "fulfilled") {
    expect(result.value.sessionId).toBe(
      familyId
    );
  } else {
    expect(result.reason).toMatchObject(
      INVALID_REFRESH_ERROR
    );
  }
}

// ==========================================
// 3. Integration Test Suite
// ==========================================

describe(
  "Authentication Service Concurrency Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();

      await initializeCredentialVerification();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ======================================
    // 4. Concurrent Login Operations
    // ======================================

    describe("Concurrent login operations", () => {
      // Test 1

      it("should create independent sessions for two concurrent logins", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const credentials = {
              email: fixture.user.email,
              password: fixture.password,
            };

            const sessions =
              await runConcurrent([
                login(credentials),
                login(credentials),
              ]);

            expect(sessions).toHaveLength(2);

            expect(
              new Set(
                sessions.map(
                  (session) => session.sessionId
                )
              ).size
            ).toBe(2);

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(2);

            for (const session of sessions) {
              await expectStoredSession(
                session
              );
            }
          }
        );
      });

      // Test 2

      it("should create five distinct sessions under concurrent login requests", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const credentials = {
              email: fixture.user.email,
              password: fixture.password,
            };

            const sessions =
              await runConcurrent(
                Array.from(
                  { length: 5 },
                  () => login(credentials)
                )
              );

            expect(
              new Set(
                sessions.map(
                  (session) => session.sessionId
                )
              ).size
            ).toBe(5);

            expect(
              new Set(
                sessions.map(
                  (session) =>
                    session.tokens.refreshToken
                )
              ).size
            ).toBe(5);

            expect(
              new Set(
                sessions.map(
                  (session) =>
                    session.tokens.accessToken
                )
              ).size
            ).toBe(5);

            const stored =
              await getUserTokens(
                fixture.user.id
              );

            expect(stored).toHaveLength(5);

            expect(
              stored.every(
                (token) =>
                  token.revokedAt === null
              )
            ).toBe(true);

            for (const session of sessions) {
              await expectStoredSession(
                session
              );
            }
          }
        );
      });

      // Test 3

      it("should create only one session when valid and invalid logins run concurrently", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const [valid, invalid] =
              await Promise.allSettled([
                login({
                  email: fixture.user.email,
                  password: fixture.password,
                }),

                login({
                  email: fixture.user.email,
                  password:
                    `${fixture.password}-wrong`,
                }),
              ]);

            const session =
              requireFulfilled(valid);

            expect(invalid.status).toBe(
              "rejected"
            );

            if (
              invalid.status === "rejected"
            ) {
              expect(
                invalid.reason
              ).toMatchObject(
                INVALID_CREDENTIALS_ERROR
              );
            }

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(1);

            await expectStoredSession(
              session
            );
          }
        );
      });

      // Test 4

      it("should preserve an existing session during concurrent new logins", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await prisma.refreshToken.findUniqueOrThrow({
                where: {
                  id: fixture.token.id,
                },
              });

            const credentials = {
              email: fixture.user.email,
              password: fixture.password,
            };

            const sessions =
              await runConcurrent([
                login(credentials),
                login(credentials),
                login(credentials),
              ]);

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(4);

            expect(
              await prisma.refreshToken.findUniqueOrThrow({
                where: {
                  id: fixture.token.id,
                },
              })
            ).toEqual(before);

            expect(
              new Set([
                fixture.familyId,
                ...sessions.map(
                  (session) => session.sessionId
                ),
              ]).size
            ).toBe(4);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });
    });

    // ======================================
    // 5. Concurrent Refresh Operations
    // ======================================

    describe("Concurrent refresh operations", () => {
      // Test 5

      it("should create only one replacement under five simultaneous refresh requests", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const results =
              await Promise.allSettled(
                Array.from(
                  { length: 5 },
                  () =>
                    refresh({
                      refreshToken:
                        fixture.refreshToken,
                    })
                )
              );

            const successful =
              results.filter(
                (result) =>
                  result.status === "fulfilled"
              );

            const rejected =
              results.filter(
                (result) =>
                  result.status === "rejected"
              );

            expect(successful).toHaveLength(1);

            expect(rejected).toHaveLength(4);

            for (const result of rejected) {
              expect(
                result.reason
              ).toMatchObject(
                INVALID_REFRESH_ERROR
              );
            }

            const tokens =
              await getFamilyTokens(
                fixture.user.id,
                fixture.familyId
              );

            expect(tokens).toHaveLength(2);

            expect(
              tokens.filter(
                (token) =>
                  token.revocationReason ===
                  AUTH_REVOCATION_REASON.ROTATED
              )
            ).toHaveLength(1);

            expect(
              tokens.filter(
                (token) =>
                  token.revocationReason ===
                  AUTH_REVOCATION_REASON.TOKEN_REUSE
              )
            ).toHaveLength(1);

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(0);

            await expectInactiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      // Test 6

      it("should rotate two independent session families concurrently", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const second =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            const sessions =
              await runConcurrent([
                refresh({
                  refreshToken:
                    fixture.refreshToken,
                }),

                refresh({
                  refreshToken:
                    second.refreshToken,
                }),
              ]);

            expect(
              new Set(
                sessions.map(
                  (session) => session.sessionId
                )
              )
            ).toEqual(
              new Set([
                fixture.familyId,
                second.familyId,
              ])
            );

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(4);

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(2);

            for (const session of sessions) {
              await expectStoredSession(
                session
              );
            }
          }
        );
      });

      // Test 7

      it("should rotate three independent families without extending their expiry", async () => {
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

            const originals = [
              fixture,
              second,
              third,
            ];

            const sessions =
              await runConcurrent(
                originals.map(
                  (original) =>
                    refresh({
                      refreshToken:
                        original.refreshToken,
                    })
                )
              );

            for (const session of sessions) {
              const original =
                originals.find(
                  (item) =>
                    item.familyId ===
                    session.sessionId
                );

              expect(original).toBeDefined();

              expect(
                session.tokens.refreshTokenExpiresAt
              ).toEqual(original?.expiresAt);

              await expectStoredSession(
                session
              );
            }

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(6);

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(3);
          }
        );
      });

      // Test 8

      it("should preserve another family when concurrent reuse detection occurs", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const other =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            const [first, duplicate, independent] =
              await Promise.allSettled([
                refresh({
                  refreshToken:
                    fixture.refreshToken,
                }),

                refresh({
                  refreshToken:
                    fixture.refreshToken,
                }),

                refresh({
                  refreshToken:
                    other.refreshToken,
                }),
              ]);

            const duplicateResults = [
              first,
              duplicate,
            ];

            expect(
              duplicateResults.filter(
                (result) =>
                  result.status === "fulfilled"
              )
            ).toHaveLength(1);

            for (
              const result of duplicateResults
            ) {
              expectValidRefreshOutcome(
                result,
                fixture.familyId
              );
            }

            const otherSession =
              requireFulfilled(independent);

            expect(
              otherSession.sessionId
            ).toBe(other.familyId);

            await expectInactiveSession(
              fixture.user.id,
              fixture.familyId
            );

            await expectStoredSession(
              otherSession
            );

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(1);
          }
        );
      });
    });

    // ======================================
    // 6. Concurrent Logout Operations
    // ======================================

    describe("Concurrent logout operations", () => {
      // Test 9

      it("should revoke the same session only once under five concurrent logout requests", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const input = {
              userId: fixture.user.id,
              sessionId: fixture.familyId,
            };

            const results =
              await runConcurrent(
                Array.from(
                  { length: 5 },
                  () => logout(input)
                )
              );

            expect(
              results.filter(
                (result) =>
                  result.revokedSessions === 1
              )
            ).toHaveLength(1);

            expect(
              results.filter(
                (result) =>
                  result.revokedSessions === 0
              )
            ).toHaveLength(4);

            const stored =
              await prisma.refreshToken.findUniqueOrThrow({
                where: {
                  id: fixture.token.id,
                },
              });

            expect(
              stored.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.LOGOUT
            );

            await expectInactiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      // Test 10

      it("should count each session only once during concurrent logout-all requests", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            const results =
              await runConcurrent(
                Array.from(
                  { length: 3 },
                  () =>
                    logoutAll({
                      userId: fixture.user.id,
                    })
                )
              );

            expect(
              results
                .map(
                  (result) =>
                    result.revokedSessions
                )
                .sort((a, b) => a - b)
            ).toEqual([0, 0, 3]);

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(0);

            const tokens =
              await getUserTokens(
                fixture.user.id
              );

            expect(tokens).toHaveLength(3);

            expect(
              tokens.every(
                (token) =>
                  token.revocationReason ===
                  AUTH_REVOCATION_REASON.LOGOUT
              )
            ).toBe(true);
          }
        );
      });

      // Test 11

      it("should independently revoke two different session families", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const second =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            const preserved =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            const results =
              await runConcurrent([
                logout({
                  userId: fixture.user.id,
                  sessionId: fixture.familyId,
                }),

                logout({
                  userId: fixture.user.id,
                  sessionId: second.familyId,
                }),
              ]);

            expect(results).toEqual([
              { revokedSessions: 1 },
              { revokedSessions: 1 },
            ]);

            await expectInactiveSession(
              fixture.user.id,
              fixture.familyId
            );

            await expectInactiveSession(
              fixture.user.id,
              second.familyId
            );

            await expectActiveSession(
              fixture.user.id,
              preserved.familyId
            );

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(1);
          }
        );
      });

      // Test 12

      it("should avoid double counting when logout races with logout-all", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            const results =
              await runConcurrent([
                logout({
                  userId: fixture.user.id,
                  sessionId: fixture.familyId,
                }),

                logoutAll({
                  userId: fixture.user.id,
                }),
              ]);

            expect(
              results.reduce(
                (sum, result) =>
                  sum + result.revokedSessions,
                0
              )
            ).toBe(3);

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(0);
          }
        );
      });
    });

    // ======================================
    // 7. Mixed Authentication Operations
    // ======================================

    describe("Mixed authentication operations", () => {
      // Test 13

      it("should leave no active family when refresh races with current session logout", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const [rotation, revocation] =
              await Promise.allSettled([
                refresh({
                  refreshToken:
                    fixture.refreshToken,
                }),

                logout({
                  userId: fixture.user.id,
                  sessionId: fixture.familyId,
                }),
              ]);

            expectValidRefreshOutcome(
              rotation,
              fixture.familyId
            );

            expect(
              requireFulfilled(revocation)
            ).toEqual({
              revokedSessions: 1,
            });

            const tokens =
              await getFamilyTokens(
                fixture.user.id,
                fixture.familyId
              );

            expect(tokens).toHaveLength(
              rotation.status === "fulfilled"
                ? 2
                : 1
            );

            expect(
              tokens.every(
                (token) =>
                  token.revokedAt !== null
              )
            ).toBe(true);

            await expectInactiveSession(
              fixture.user.id,
              fixture.familyId
            );

            if (
              rotation.status === "fulfilled"
            ) {
              await expect(
                refresh({
                  refreshToken:
                    rotation.value.tokens.refreshToken,
                })
              ).rejects.toMatchObject(
                INVALID_REFRESH_ERROR
              );
            }
          }
        );
      });

      // Test 14

      it("should revoke every family when refresh races with logout-all", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const second =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            const [rotation, revocation] =
              await Promise.allSettled([
                refresh({
                  refreshToken:
                    fixture.refreshToken,
                }),

                logoutAll({
                  userId: fixture.user.id,
                }),
              ]);

            expectValidRefreshOutcome(
              rotation,
              fixture.familyId
            );

            expect(
              requireFulfilled(revocation)
            ).toEqual({
              revokedSessions: 2,
            });

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(0);

            await expectInactiveSession(
              fixture.user.id,
              fixture.familyId
            );

            await expectInactiveSession(
              fixture.user.id,
              second.familyId
            );
          }
        );
      });

      // Test 15

      it("should preserve a newly created independent session when login races with current logout", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const [newLogin, revocation] =
              await Promise.allSettled([
                login({
                  email: fixture.user.email,
                  password: fixture.password,
                }),

                logout({
                  userId: fixture.user.id,
                  sessionId: fixture.familyId,
                }),
              ]);

            const session =
              requireFulfilled(newLogin);

            expect(
              requireFulfilled(revocation)
            ).toEqual({
              revokedSessions: 1,
            });

            expect(session.sessionId).not.toBe(
              fixture.familyId
            );

            await expectInactiveSession(
              fixture.user.id,
              fixture.familyId
            );

            await expectStoredSession(
              session
            );

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(1);
          }
        );
      });

      // Test 16

      it("should maintain a valid serialized outcome when login races with logout-all", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const [newLogin, revocation] =
              await Promise.allSettled([
                login({
                  email: fixture.user.email,
                  password: fixture.password,
                }),

                logoutAll({
                  userId: fixture.user.id,
                }),
              ]);

            const session =
              requireFulfilled(newLogin);

            const result =
              requireFulfilled(revocation);

            expect([1, 2]).toContain(
              result.revokedSessions
            );

            expect(session.sessionId).not.toBe(
              fixture.familyId
            );

            await expectInactiveSession(
              fixture.user.id,
              fixture.familyId
            );

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(2);

            if (
              result.revokedSessions === 2
            ) {
              await expectInactiveSession(
                fixture.user.id,
                session.sessionId
              );

              expect(
                await countUnrevokedTokens(
                  fixture.user.id
                )
              ).toBe(0);
            } else {
              await expectStoredSession(
                session
              );

              expect(
                await countUnrevokedTokens(
                  fixture.user.id
                )
              ).toBe(1);
            }
          }
        );
      });

      // Test 17

      it("should preserve independent login and refresh sessions during concurrent operations", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const sessions =
              await runConcurrent([
                login({
                  email: fixture.user.email,
                  password: fixture.password,
                }),

                refresh({
                  refreshToken:
                    fixture.refreshToken,
                }),
              ]);

            expect(
              new Set(
                sessions.map(
                  (session) => session.sessionId
                )
              ).size
            ).toBe(2);

            expect(
              sessions.some(
                (session) =>
                  session.sessionId ===
                  fixture.familyId
              )
            ).toBe(true);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(3);

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(2);

            for (const session of sessions) {
              await expectStoredSession(
                session
              );
            }
          }
        );
      });

      // Test 18

      it("should maintain consistent revocation history when reuse detection races with logout", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const rotated =
              await refresh({
                refreshToken:
                  fixture.refreshToken,
              });

            const [reuse, revocation] =
              await Promise.allSettled([
                refresh({
                  refreshToken:
                    fixture.refreshToken,
                }),

                logout({
                  userId: fixture.user.id,
                  sessionId: fixture.familyId,
                }),
              ]);

            expect(reuse.status).toBe(
              "rejected"
            );

            if (
              reuse.status === "rejected"
            ) {
              expect(
                reuse.reason
              ).toMatchObject(
                INVALID_REFRESH_ERROR
              );
            }

            const result =
              requireFulfilled(revocation);

            const replacement =
              await prisma.refreshToken.findUniqueOrThrow({
                where: {
                  tokenHash: hashRefreshToken(
                    rotated.tokens.refreshToken
                  ),
                },
              });

            expect(
              replacement.revokedAt
            ).not.toBeNull();

            if (
              result.revokedSessions === 1
            ) {
              expect(
                replacement.revocationReason
              ).toBe(
                AUTH_REVOCATION_REASON.LOGOUT
              );
            } else {
              expect(
                result.revokedSessions
              ).toBe(0);

              expect(
                replacement.revocationReason
              ).toBe(
                AUTH_REVOCATION_REASON.TOKEN_REUSE
              );
            }

            const original =
              await prisma.refreshToken.findUniqueOrThrow({
                where: {
                  id: fixture.token.id,
                },
              });

            expect(
              original.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );

            expect(
              original.replacedByTokenId
            ).toBe(replacement.id);

            expect(
              await countUnrevokedTokens(
                fixture.user.id
              )
            ).toBe(0);
          }
        );
      });
    });

    // ======================================
    // 8. Cross-User Concurrency Isolation
    // ======================================

    describe("Cross-user concurrency isolation", () => {
      // Test 19

      it("should create and rotate independent sessions for different users concurrently", async () => {
        await withCommittedAuthFixture(
          async (first) => {
            await withCommittedAuthFixture(
              async (second) => {
                const sessions =
                  await runConcurrent([
                    login({
                      email: first.user.email,
                      password: first.password,
                    }),

                    refresh({
                      refreshToken:
                        first.refreshToken,
                    }),

                    login({
                      email: second.user.email,
                      password: second.password,
                    }),

                    refresh({
                      refreshToken:
                        second.refreshToken,
                    }),
                  ]);

                expect(sessions).toHaveLength(4);

                expect(
                  sessions.filter(
                    (session) =>
                      session.user.id ===
                      first.user.id
                  )
                ).toHaveLength(2);

                expect(
                  sessions.filter(
                    (session) =>
                      session.user.id ===
                      second.user.id
                  )
                ).toHaveLength(2);

                expect(
                  await countUnrevokedTokens(
                    first.user.id
                  )
                ).toBe(2);

                expect(
                  await countUnrevokedTokens(
                    second.user.id
                  )
                ).toBe(2);

                for (const session of sessions) {
                  await expectStoredSession(
                    session
                  );

                  const otherUserId =
                    session.user.id ===
                    first.user.id
                      ? second.user.id
                      : first.user.id;

                  await expectInactiveSession(
                    otherUserId,
                    session.sessionId
                  );
                }
              }
            );
          }
        );
      });

      // Test 20

      it("should isolate logout-all from another user's concurrent login and refresh", async () => {
        await withCommittedAuthFixture(
          async (first) => {
            await withCommittedAuthFixture(
              async (second) => {
                await createAuthTokenFixture(
                  prisma,
                  first.user.id
                );

                const [revocation, newLogin, rotation] =
                  await Promise.allSettled([
                    logoutAll({
                      userId: first.user.id,
                    }),

                    login({
                      email: second.user.email,
                      password: second.password,
                    }),

                    refresh({
                      refreshToken:
                        second.refreshToken,
                    }),
                  ]);

                expect(
                  requireFulfilled(revocation)
                ).toEqual({
                  revokedSessions: 2,
                });

                const newSession =
                  requireFulfilled(newLogin);

                const rotatedSession =
                  requireFulfilled(rotation);

                expect(
                  newSession.user.id
                ).toBe(second.user.id);

                expect(
                  rotatedSession.user.id
                ).toBe(second.user.id);

                expect(
                  rotatedSession.sessionId
                ).toBe(second.familyId);

                expect(
                  await countUnrevokedTokens(
                    first.user.id
                  )
                ).toBe(0);

                expect(
                  await countUnrevokedTokens(
                    second.user.id
                  )
                ).toBe(2);

                await expectStoredSession(
                  newSession
                );

                await expectStoredSession(
                  rotatedSession
                );

                await expectInactiveSession(
                  first.user.id,
                  first.familyId
                );
              }
            );
          }
        );
      });
    });
  }
);