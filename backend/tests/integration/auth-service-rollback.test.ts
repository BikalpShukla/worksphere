import { randomUUID } from "node:crypto";

import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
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

import * as tokenRepository from
  "../../src/modules/auth/repositories/refresh-token.repository";

import * as jwtUtility from
  "../../src/modules/auth/utils/jwt.util";

import * as refreshTokenUtility from
  "../../src/modules/auth/utils/refresh-token.util";

import {
  AUTH_REVOCATION_REASON,
} from "../../src/modules/auth/types/auth-repository.types";

import {
  mapDatabaseError,
} from "../../src/errors/database-error.mapper";

// ==========================================
// 1. Database State Helpers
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

async function getActiveSession(
  userId: string,
  familyId: string
) {
  return tokenRepository.findActiveSession({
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

async function captureError(
  operation: () => Promise<unknown>
): Promise<unknown> {
  try {
    await operation();
  } catch (error: unknown) {
    return error;
  }

  throw new Error(
    "Expected operation to fail."
  );
}

// ==========================================
// 2. Integration Test Suite
// ==========================================

describe(
  "Authentication Service Transaction Rollback Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();

      await initializeCredentialVerification();
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ======================================
    // 3. Login Transaction Rollback
    // ======================================

    describe("Login transaction rollback", () => {
      it("should leave no session when token creation fails", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const failure = new Error(
              "Injected token creation failure"
            );

            const spy = vi.spyOn(
              tokenRepository,
              "createRefreshToken"
            ).mockRejectedValueOnce(failure);

            await expect(
              login({
                email: fixture.user.email,
                password: fixture.password,
              })
            ).rejects.toBe(failure);

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(0);
          }
        );
      });

      it("should roll back token creation when access token generation fails", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const failure = new Error(
              "Injected JWT generation failure"
            );

            const spy = vi.spyOn(
              jwtUtility,
              "generateAccessToken"
            ).mockImplementationOnce(() => {
              throw failure;
            });

            await expect(
              login({
                email: fixture.user.email,
                password: fixture.password,
              })
            ).rejects.toBe(failure);

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(0);
          }
        );
      });

      it("should preserve existing sessions when another login fails", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const failure = new Error(
              "Injected second login failure"
            );

            vi.spyOn(
              jwtUtility,
              "generateAccessToken"
            ).mockImplementationOnce(() => {
              throw failure;
            });

            await expect(
              login({
                email: fixture.user.email,
                password: fixture.password,
              })
            ).rejects.toBe(failure);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      it("should allow successful login after a rolled-back login attempt", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const credentials = {
              email: fixture.user.email,
              password: fixture.password,
            };

            const failure = new Error(
              "Injected temporary login failure"
            );

            const spy = vi.spyOn(
              jwtUtility,
              "generateAccessToken"
            ).mockImplementationOnce(() => {
              throw failure;
            });

            await expect(
              login(credentials)
            ).rejects.toBe(failure);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(0);

            spy.mockRestore();

            const session =
              await login(credentials);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(1);

            await expectActiveSession(
              fixture.user.id,
              session.sessionId
            );
          }
        );
      });
    });

    // ======================================
    // 4. Refresh Rotation Rollback
    // ======================================

    describe("Refresh rotation rollback", () => {
      it("should preserve the original token when claiming fails", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const failure = new Error(
              "Injected token claim failure"
            );

            const spy = vi.spyOn(
              tokenRepository,
              "claimRefreshTokenForRotation"
            ).mockRejectedValueOnce(failure);

            await expect(
              refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            ).rejects.toBe(failure);

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      it("should roll back the original claim when replacement creation fails", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const failure = new Error(
              "Injected replacement creation failure"
            );

            const spy = vi.spyOn(
              tokenRepository,
              "createRefreshToken"
            ).mockRejectedValueOnce(failure);

            await expect(
              refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            ).rejects.toBe(failure);

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      it("should roll back claim and replacement creation when linking throws", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const failure = new Error(
              "Injected replacement linking failure"
            );

            const spy = vi.spyOn(
              tokenRepository,
              "linkReplacementToken"
            ).mockRejectedValueOnce(failure);

            await expect(
              refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            ).rejects.toBe(failure);

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      it("should roll back rotation when replacement linking returns false", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const spy = vi.spyOn(
              tokenRepository,
              "linkReplacementToken"
            ).mockResolvedValueOnce(false);

            await expect(
              refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            ).rejects.toMatchObject({
              statusCode: 500,
              code:
                "REFRESH_TOKEN_ROTATION_FAILED",
            });

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      it("should roll back complete rotation when JWT generation fails", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const failure = new Error(
              "Injected refresh JWT failure"
            );

            const spy = vi.spyOn(
              jwtUtility,
              "generateAccessToken"
            ).mockImplementationOnce(() => {
              throw failure;
            });

            await expect(
              refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            ).rejects.toBe(failure);

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      it("should allow the original refresh token to rotate after rollback", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const failure = new Error(
              "Injected temporary rotation failure"
            );

            const spy = vi.spyOn(
              jwtUtility,
              "generateAccessToken"
            ).mockImplementationOnce(() => {
              throw failure;
            });

            await expect(
              refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            ).rejects.toBe(failure);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(1);

            spy.mockRestore();

            const rotated = await refresh({
              refreshToken:
                fixture.refreshToken,
            });

            expect(rotated.sessionId).toBe(
              fixture.familyId
            );

            const tokens =
              await getUserTokens(
                fixture.user.id
              );

            expect(tokens).toHaveLength(2);

            const original =
              tokens.find(
                (token) =>
                  token.id === fixture.token.id
              );

            expect(
              original?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );

            expect(
              tokens.filter(
                (token) =>
                  token.revokedAt === null
              )
            ).toHaveLength(1);
          }
        );
      });
    });

    // ======================================
    // 5. Logout Transaction Rollback
    // ======================================

    describe("Logout transaction rollback", () => {
      it("should roll back current session revocation after a dependency failure", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const failure = new Error(
              "Injected post-revocation failure"
            );

            const original =
              tokenRepository.revokeTokenFamily;

            const spy = vi.spyOn(
              tokenRepository,
              "revokeTokenFamily"
            ).mockImplementationOnce(
              async (input, transaction) => {
                const count = await original(
                  input,
                  transaction
                );

                expect(count).toBe(1);

                throw failure;
              }
            );

            await expect(
              logout({
                userId: fixture.user.id,
                sessionId: fixture.familyId,
              })
            ).rejects.toBe(failure);

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      it("should roll back all-session revocation after a dependency failure", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const second =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            const before =
              await getUserTokens(
                fixture.user.id
              );

            const failure = new Error(
              "Injected logout-all failure"
            );

            const original =
              tokenRepository.revokeAllUserSessions;

            const spy = vi.spyOn(
              tokenRepository,
              "revokeAllUserSessions"
            ).mockImplementationOnce(
              async (input, transaction) => {
                const count = await original(
                  input,
                  transaction
                );

                expect(count).toBe(2);

                throw failure;
              }
            );

            await expect(
              logoutAll({
                userId: fixture.user.id,
              })
            ).rejects.toBe(failure);

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );

            await expectActiveSession(
              fixture.user.id,
              second.familyId
            );
          }
        );
      });

      it("should allow current session logout after rollback", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const input = {
              userId: fixture.user.id,
              sessionId: fixture.familyId,
            };

            const failure = new Error(
              "Injected temporary logout failure"
            );

            const original =
              tokenRepository.revokeTokenFamily;

            const spy = vi.spyOn(
              tokenRepository,
              "revokeTokenFamily"
            ).mockImplementationOnce(
              async (data, transaction) => {
                expect(
                  await original(
                    data,
                    transaction
                  )
                ).toBe(1);

                throw failure;
              }
            );

            await expect(
              logout(input)
            ).rejects.toBe(failure);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );

            spy.mockRestore();

            expect(
              await logout(input)
            ).toEqual({
              revokedSessions: 1,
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

      it("should allow logout all after rollback", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            const input = {
              userId: fixture.user.id,
            };

            const failure = new Error(
              "Injected temporary logout-all failure"
            );

            const original =
              tokenRepository.revokeAllUserSessions;

            const spy = vi.spyOn(
              tokenRepository,
              "revokeAllUserSessions"
            ).mockImplementationOnce(
              async (data, transaction) => {
                expect(
                  await original(
                    data,
                    transaction
                  )
                ).toBe(2);

                throw failure;
              }
            );

            await expect(
              logoutAll(input)
            ).rejects.toBe(failure);

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                  revokedAt: null,
                },
              })
            ).toBe(2);

            spy.mockRestore();

            expect(
              await logoutAll(input)
            ).toEqual({
              revokedSessions: 2,
            });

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
    });

    // ======================================
    // 6. Database Failure and Recovery
    // ======================================

    describe("Database failure and recovery", () => {
      it("should roll back login when a real duplicate token hash constraint fails", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const spy = vi.spyOn(
              refreshTokenUtility,
              "generateRefreshTokenSession"
            ).mockReturnValueOnce({
              familyId: randomUUID(),
              refreshToken:
                fixture.refreshToken,
              tokenHash:
                fixture.tokenHash,
              expiresAt:
                fixture.expiresAt,
            });

            const error = await captureError(
              () => login({
                email: fixture.user.email,
                password: fixture.password,
              })
            );

            expect(spy).toHaveBeenCalledTimes(1);

            expect(error).toMatchObject({
              code: "P2002",
            });

            expect(
              mapDatabaseError(error)
            ).toMatchObject({
              statusCode: 409,
              code: "DUPLICATE_RESOURCE",
            });

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);
          }
        );
      });

      it("should roll back refresh when a real duplicate token hash constraint fails", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const spy = vi.spyOn(
              refreshTokenUtility,
              "generateRefreshToken"
            ).mockReturnValueOnce({
              refreshToken:
                fixture.refreshToken,
              tokenHash:
                fixture.tokenHash,
              expiresAt:
                fixture.expiresAt,
            });

            const error = await captureError(
              () => refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            );

            expect(spy).toHaveBeenCalledTimes(1);

            expect(error).toMatchObject({
              code: "P2002",
            });

            expect(
              mapDatabaseError(error)
            ).toMatchObject({
              statusCode: 409,
              code: "DUPLICATE_RESOURCE",
            });

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      it("should roll back refresh when replacement linking violates a real foreign key constraint", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getUserTokens(
                fixture.user.id
              );

            const original =
              tokenRepository.linkReplacementToken;

            const spy = vi.spyOn(
              tokenRepository,
              "linkReplacementToken"
            ).mockImplementationOnce(
              async (input, transaction) => {
                return original(
                  {
                    ...input,
                    replacementTokenId:
                      randomUUID(),
                  },
                  transaction
                );
              }
            );

            const error = await captureError(
              () => refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            );

            expect(spy).toHaveBeenCalledTimes(1);

            expect(error).toMatchObject({
              code: "P2003",
            });

            expect(
              mapDatabaseError(error)
            ).toMatchObject({
              statusCode: 409,
              code: "FOREIGN_KEY_CONFLICT",
            });

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toEqual(before);

            await expectActiveSession(
              fixture.user.id,
              fixture.familyId
            );
          }
        );
      });

      it("should recover authentication operations after a real database constraint failure", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const spy = vi.spyOn(
              refreshTokenUtility,
              "generateRefreshToken"
            ).mockReturnValueOnce({
              refreshToken:
                fixture.refreshToken,
              tokenHash:
                fixture.tokenHash,
              expiresAt:
                fixture.expiresAt,
            });

            await expect(
              refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            ).rejects.toMatchObject({
              code: "P2002",
            });

            expect(spy).toHaveBeenCalledTimes(1);

            expect(
              await getUserTokens(
                fixture.user.id
              )
            ).toHaveLength(1);

            spy.mockRestore();

            const rotated = await refresh({
              refreshToken:
                fixture.refreshToken,
            });

            expect(rotated.sessionId).toBe(
              fixture.familyId
            );

            const session = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            expect(session.sessionId).not.toBe(
              fixture.familyId
            );

            expect(
              await logoutAll({
                userId: fixture.user.id,
              })
            ).toEqual({
              revokedSessions: 2,
            });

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
    });
  }
);