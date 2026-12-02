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
  initializeCredentialVerification,
} from "../../src/modules/auth/services/credential.service";

import {
  verifyAccessToken,
} from "../../src/modules/auth/utils/jwt.util";

import {
  generateRefreshToken,
  hashRefreshToken,
  isValidRefreshToken,
} from "../../src/modules/auth/utils/refresh-token.util";

import {
  findActiveSession,
} from "../../src/modules/auth/repositories/refresh-token.repository";

import {
  AUTH_REVOCATION_REASON,
} from "../../src/modules/auth/types/auth-repository.types";

import {
  env,
} from "../../src/config/env";

// ==========================================
// 1. Integration Test Configuration
// ==========================================

const INVALID_REFRESH_ERROR = {
  statusCode: 401,
  code: "INVALID_REFRESH_TOKEN",
};

const EXPIRED_REFRESH_ERROR = {
  statusCode: 401,
  code: "REFRESH_TOKEN_EXPIRED",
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

async function createExpiredTokenFixture(
  userId: string,
  expiresAt: Date
) {
  const generatedToken = generateRefreshToken();
  const createdAt = new Date(expiresAt.getTime() - 60_000);

  const token = await prisma.refreshToken.create({
    data: {
      userId,
      familyId: randomUUID(),
      tokenHash: generatedToken.tokenHash,
      createdAt,
      expiresAt,
    },
  });

  return {
    token,
    familyId: token.familyId,
    refreshToken: generatedToken.refreshToken,
    tokenHash: generatedToken.tokenHash,
    expiresAt,
  };
}

// ==========================================
// 3. Integration Test Suite
// ==========================================

describe(
  "Authentication Refresh Service Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();

      await initializeCredentialVerification();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ==========================================
    // 4. Login-to-Refresh Lifecycle
    // ==========================================

    describe("Login-to-refresh lifecycle", () => {
      it("should refresh a session created by the production login service", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const initial = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const rotated = await refresh({
              refreshToken:
                initial.tokens.refreshToken,
            });

            expect(rotated.user.id).toBe(
              fixture.user.id
            );

            expect(rotated.sessionId).toBe(
              initial.sessionId
            );

            expect(
              rotated.tokens.refreshToken
            ).not.toBe(
              initial.tokens.refreshToken
            );

            expect(
              rotated.tokens.accessToken
            ).not.toBe(
              initial.tokens.accessToken
            );
          }
        );
      });

      it("should issue a valid JWT for the existing session family", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const initial = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const rotated = await refresh({
              refreshToken:
                initial.tokens.refreshToken,
            });

            const initialClaims =
              verifyAccessToken(
                initial.tokens.accessToken
              );

            const rotatedClaims =
              verifyAccessToken(
                rotated.tokens.accessToken
              );

            expect(rotatedClaims.userId).toBe(
              fixture.user.id
            );

            expect(rotatedClaims.sessionId).toBe(
              initial.sessionId
            );

            expect(rotatedClaims.tokenId).not.toBe(
              initialClaims.tokenId
            );

            expect(rotated.tokens.tokenType).toBe(
              "Bearer"
            );

            expect(rotated.tokens.expiresIn).toBe(
              env.JWT_ACCESS_TTL_SECONDS
            );
          }
        );
      });

      it("should return current user information after a profile update", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const initial = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const updatedName =
              "Updated Authentication Test User";

            await prisma.user.update({
              where: {
                id: fixture.user.id,
              },
              data: {
                name: updatedName,
              },
            });

            const rotated = await refresh({
              refreshToken:
                initial.tokens.refreshToken,
            });

            expect(rotated.user.name).toBe(
              updatedName
            );

            expect(rotated.user.id).toBe(
              fixture.user.id
            );

            expect(rotated.user.name).not.toBe(
              initial.user.name
            );
          }
        );
      });

      it("should preserve platform administrator information", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const initial = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const rotated = await refresh({
              refreshToken:
                initial.tokens.refreshToken,
            });

            expect(
              rotated.user.isPlatformAdmin
            ).toBe(true);

            expect(rotated.user.isActive).toBe(true);
          },
          {
            isPlatformAdmin: true,
          }
        );
      });

      it("should return only the approved public user fields", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const result = await refresh({
              refreshToken: fixture.refreshToken,
            });

            expect(result.user).toEqual({
              id: fixture.user.id,
              name: fixture.user.name,
              email: fixture.user.email,
              isPlatformAdmin:
                fixture.user.isPlatformAdmin,
              isActive: fixture.user.isActive,
              emailVerifiedAt:
                fixture.user.emailVerifiedAt,
            });

            expect(result.user).not.toHaveProperty(
              "passwordHash"
            );

            expect(result.user).not.toHaveProperty(
              "password"
            );
          }
        );
      });
    });

    // ==========================================
    // 5. Token Persistence and Integrity
    // ==========================================

    describe("Token persistence and integrity", () => {
      it("should generate a valid replacement token and persist its exact hash", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const result = await refresh({
              refreshToken: fixture.refreshToken,
            });

            expect(
              isValidRefreshToken(
                result.tokens.refreshToken
              )
            ).toBe(true);

            const replacement =
              await getStoredToken(
                result.tokens.refreshToken
              );

            expect(replacement.tokenHash).toBe(
              hashRefreshToken(
                result.tokens.refreshToken
              )
            );

            expect(replacement.tokenHash).not.toBe(
              fixture.tokenHash
            );

            expect(replacement.tokenHash).not.toBe(
              result.tokens.refreshToken
            );

            expect(replacement.userId).toBe(
              fixture.user.id
            );
          }
        );
      });

      it("should record consistent rotation timestamps on the original token", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const beforeRefresh = Date.now();

            await refresh({
              refreshToken: fixture.refreshToken,
            });

            const afterRefresh = Date.now();

            const original =
              await getStoredToken(
                fixture.refreshToken
              );

            expect(original.revokedAt).not.toBeNull();

            expect(original.lastUsedAt).toEqual(
              original.revokedAt
            );

            expect(original.revocationReason).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );

            if (!original.revokedAt) {
              throw new Error(
                "Original token was not revoked."
              );
            }

            expect(
              original.revokedAt.getTime()
            ).toBeGreaterThanOrEqual(
              beforeRefresh
            );

            expect(
              original.revokedAt.getTime()
            ).toBeLessThanOrEqual(
              afterRefresh
            );
          }
        );
      });

      it("should initialize replacement token lifecycle fields correctly", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const result = await refresh({
              refreshToken: fixture.refreshToken,
            });

            const replacement =
              await getStoredToken(
                result.tokens.refreshToken
              );

            expect(replacement.revokedAt).toBeNull();

            expect(
              replacement.revocationReason
            ).toBeNull();

            expect(
              replacement.replacedByTokenId
            ).toBeNull();

            expect(
              replacement.lastUsedAt
            ).toBeNull();

            expect(replacement.id).not.toBe(
              fixture.token.id
            );
          }
        );
      });

      it("should maintain a complete replacement chain across successive rotations", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            let currentRefreshToken =
              fixture.refreshToken;

            const tokenValues = [
              currentRefreshToken,
            ];

            for (
              let rotation = 0;
              rotation < 3;
              rotation++
            ) {
              const result = await refresh({
                refreshToken: currentRefreshToken,
              });

              expect(result.sessionId).toBe(
                fixture.familyId
              );

              currentRefreshToken =
                result.tokens.refreshToken;

              tokenValues.push(
                currentRefreshToken
              );
            }

            expect(
              new Set(tokenValues).size
            ).toBe(4);

            const records = await Promise.all(
              tokenValues.map(
                (token) => getStoredToken(token)
              )
            );

            for (
              let index = 0;
              index < records.length - 1;
              index++
            ) {
              const current = records[index];

              const next = records[index + 1];

              if (!current || !next) {
                throw new Error(
                  "Incomplete token replacement chain."
                );
              }

              expect(
                current.replacedByTokenId
              ).toBe(next.id);

              expect(
                current.revocationReason
              ).toBe(
                AUTH_REVOCATION_REASON.ROTATED
              );

              expect(current.revokedAt).not.toBeNull();

              expect(current.familyId).toBe(
                fixture.familyId
              );
            }

            const familyTokens =
              await getFamilyTokens(
                fixture.user.id,
                fixture.familyId
              );

            expect(familyTokens).toHaveLength(4);

            expect(
              familyTokens.filter(
                (token) =>
                  token.revokedAt === null
              )
            ).toHaveLength(1);

            const latest =
              await getStoredToken(
                currentRefreshToken
              );

            expect(latest.revokedAt).toBeNull();

            expect(
              latest.replacedByTokenId
            ).toBeNull();
          }
        );
      });

      it("should expose the replacement through active session lookup", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const result = await refresh({
              refreshToken: fixture.refreshToken,
            });

            const replacement =
              await getStoredToken(
                result.tokens.refreshToken
              );

            const activeSession =
              await findActiveSession({
                userId: fixture.user.id,
                familyId: fixture.familyId,
                currentTime: new Date(),
              });

            expect(activeSession?.id).toBe(
              replacement.id
            );

            expect(activeSession?.id).not.toBe(
              fixture.token.id
            );

            expect(activeSession?.familyId).toBe(
              fixture.familyId
            );
          }
        );
      });
    });

    // ==========================================
    // 6. Invalid Input and Account Validation
    // ==========================================

    describe("Invalid input and account validation", () => {
      it("should reject malformed refresh token input", async () => {
        const invalidInputs: unknown[] = [
          null,
          undefined,
          {},
          {
            refreshToken: "",
          },
          {
            refreshToken: "invalid-token",
          },
          {
            refreshToken: 123,
          },
          {
            refreshToken: "g".repeat(64),
          },
        ];

        for (const input of invalidInputs) {
          await expect(
            refresh(input)
          ).rejects.toMatchObject(
            INVALID_REFRESH_ERROR
          );
        }
      });

      it("should reject unexpected input properties without mutating the session", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getFamilyTokens(
                fixture.user.id,
                fixture.familyId
              );

            await expect(
              refresh({
                refreshToken:
                  fixture.refreshToken,
                userId: fixture.user.id,
              })
            ).rejects.toMatchObject(
              INVALID_REFRESH_ERROR
            );

            const after =
              await getFamilyTokens(
                fixture.user.id,
                fixture.familyId
              );

            expect(after).toEqual(before);
          }
        );
      });

      it("should reject a valid-format token that does not exist in the database", async () => {
        const unknownToken =
          generateRefreshToken();

        expect(
          await prisma.refreshToken.findUnique({
            where: {
              tokenHash:
                unknownToken.tokenHash,
            },
          })
        ).toBeNull();

        await expect(
          refresh({
            refreshToken:
              unknownToken.refreshToken,
          })
        ).rejects.toMatchObject(
          INVALID_REFRESH_ERROR
        );
      });

      it("should reject an inactive account without rotating its token", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const before =
              await getFamilyTokens(
                fixture.user.id,
                fixture.familyId
              );

            await expect(
              refresh({
                refreshToken:
                  fixture.refreshToken,
              })
            ).rejects.toMatchObject(
              INVALID_REFRESH_ERROR
            );

            const after =
              await getFamilyTokens(
                fixture.user.id,
                fixture.familyId
              );

            expect(after).toEqual(before);
          },
          {
            isActive: false,
          }
        );
      });

      it("should reject an account disabled after successful login", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const initial = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            await prisma.user.update({
              where: {
                id: fixture.user.id,
              },
              data: {
                isActive: false,
              },
            });

            const before =
              await getFamilyTokens(
                fixture.user.id,
                initial.sessionId
              );

            await expect(
              refresh({
                refreshToken:
                  initial.tokens.refreshToken,
              })
            ).rejects.toMatchObject(
              INVALID_REFRESH_ERROR
            );

            const after =
              await getFamilyTokens(
                fixture.user.id,
                initial.sessionId
              );

            expect(after).toEqual(before);

            const activeSession =
              await findActiveSession({
                userId: fixture.user.id,
                familyId: initial.sessionId,
                currentTime: new Date(),
              });

            expect(activeSession).toBeNull();
          }
        );
      });
    });

    // ==========================================
    // 7. Expiration and Session Integrity
    // ==========================================

    describe("Expiration and session integrity", () => {
      it("should reject an expired refresh token without modifying its history", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const expiredToken =
              await createExpiredTokenFixture(
                fixture.user.id,
                new Date(Date.now() - 60_000)
              );

            expect(expiredToken.token.createdAt.getTime()).toBeLessThan(
              expiredToken.expiresAt.getTime()
            );

            const before =
              await getFamilyTokens(
                fixture.user.id,
                expiredToken.familyId
              );

            await expect(
              refresh({
                refreshToken:
                  expiredToken.refreshToken,
              })
            ).rejects.toMatchObject(
              EXPIRED_REFRESH_ERROR
            );

            const after =
              await getFamilyTokens(
                fixture.user.id,
                expiredToken.familyId
              );

            expect(after).toEqual(before);
          }
        );
      });

      it("should reject a token whose expiration has reached the current time", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const boundaryToken =
              await createExpiredTokenFixture(
                fixture.user.id,
                new Date()
              );

            expect(boundaryToken.token.createdAt.getTime()).toBeLessThan(
              boundaryToken.expiresAt.getTime()
            );

            await expect(
              refresh({
                refreshToken:
                  boundaryToken.refreshToken,
              })
            ).rejects.toMatchObject(
              EXPIRED_REFRESH_ERROR
            );

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                  familyId:
                    boundaryToken.familyId,
                },
              })
            ).toBe(1);
          }
        );
      });

      it("should preserve the exact original expiration across multiple rotations", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const initial = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const originalExpiry =
              initial.tokens.refreshTokenExpiresAt;

            let currentRefreshToken =
              initial.tokens.refreshToken;

            for (
              let rotation = 0;
              rotation < 3;
              rotation++
            ) {
              const result = await refresh({
                refreshToken:
                  currentRefreshToken,
              });

              expect(
                result.tokens.refreshTokenExpiresAt
              ).toEqual(originalExpiry);

              currentRefreshToken =
                result.tokens.refreshToken;
            }

            const familyTokens =
              await getFamilyTokens(
                fixture.user.id,
                initial.sessionId
              );

            expect(familyTokens).toHaveLength(4);

            for (const token of familyTokens) {
              expect(token.expiresAt).toEqual(
                originalExpiry
              );
            }
          }
        );
      });

      it("should preserve a shorter remaining session lifetime", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const originalExpiry = new Date(
              Date.now() + 120_000
            );

            const initial =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id,
                {
                  expiresAt: originalExpiry,
                }
              );

            const result = await refresh({
              refreshToken:
                initial.refreshToken,
            });

            const replacement =
              await getStoredToken(
                result.tokens.refreshToken
              );

            expect(
              result.tokens.refreshTokenExpiresAt
            ).toEqual(originalExpiry);

            expect(replacement.expiresAt).toEqual(
              originalExpiry
            );
          }
        );
      });

      it("should leave another user's session unchanged during refresh", async () => {
        await withCommittedAuthFixture(
          async (firstFixture) => {
            await withCommittedAuthFixture(
              async (secondFixture) => {
                const before =
                  await getFamilyTokens(
                    secondFixture.user.id,
                    secondFixture.familyId
                  );

                await refresh({
                  refreshToken:
                    firstFixture.refreshToken,
                });

                const after =
                  await getFamilyTokens(
                    secondFixture.user.id,
                    secondFixture.familyId
                  );

                expect(after).toEqual(before);

                const activeSession =
                  await findActiveSession({
                    userId:
                      secondFixture.user.id,
                    familyId:
                      secondFixture.familyId,
                    currentTime: new Date(),
                  });

                expect(activeSession?.id).toBe(
                  secondFixture.token.id
                );
              }
            );
          }
        );
      });
    });
  }
);