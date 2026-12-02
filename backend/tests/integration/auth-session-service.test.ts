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
  login,
} from "../../src/modules/auth/services/session.service";

import {
  initializeCredentialVerification,
} from "../../src/modules/auth/services/credential.service";

import {
  verifyAccessToken,
} from "../../src/modules/auth/utils/jwt.util";

import {
  hashRefreshToken,
  isValidRefreshToken,
} from "../../src/modules/auth/utils/refresh-token.util";

import {
  hashPassword,
} from "../../src/modules/auth/utils/password.util";

import {
  findActiveSession,
} from "../../src/modules/auth/repositories/refresh-token.repository";

import {
  env,
} from "../../src/config/env";

const INVALID_CREDENTIALS_ERROR = {
  statusCode: 401,
  code: "INVALID_AUTHENTICATION_CREDENTIALS",
};

describe(
  "Authentication Login and Session Service Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();

      await initializeCredentialVerification();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ==========================================
    // 1. Successful Login
    // ==========================================

    describe("Successful login", () => {
      it("should authenticate a valid user and create a session", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );

            expect(result.user.email).toBe(
              fixture.user.email
            );

            expect(result.sessionId).toBeTruthy();

            expect(result.tokens.accessToken).toBeTruthy();

            expect(result.tokens.refreshToken).toBeTruthy();

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              })
            ).toBe(1);
          }
        );
      });

      it("should normalize uppercase email addresses", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email.toUpperCase(),
              password: fixture.password,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );
          }
        );
      });

      it("should normalize surrounding email whitespace", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: `  ${fixture.user.email}  `,
              password: fixture.password,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );
          }
        );
      });

      it("should authenticate platform administrator accounts", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            expect(
              result.user.isPlatformAdmin
            ).toBe(true);

            expect(result.user.isActive).toBe(true);
          },
          {
            isPlatformAdmin: true,
          }
        );
      });

      it("should exclude password hashes from public user information", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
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
    // 2. Token Generation and Storage
    // ==========================================

    describe("Token generation and storage", () => {
      it("should issue a valid signed JWT access token", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const verifiedToken =
              verifyAccessToken(
                result.tokens.accessToken
              );

            expect(verifiedToken.userId).toBe(
              fixture.user.id
            );

            expect(verifiedToken.sessionId).toBe(
              result.sessionId
            );

            expect(result.tokens.tokenType).toBe(
              "Bearer"
            );

            expect(result.tokens.expiresIn).toBe(
              env.JWT_ACCESS_TTL_SECONDS
            );
          }
        );
      });

      it("should generate a valid opaque refresh token", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            expect(
              isValidRefreshToken(
                result.tokens.refreshToken
              )
            ).toBe(true);

            expect(
              result.tokens.refreshToken
            ).toHaveLength(64);
          }
        );
      });

      it("should persist only the refresh token hash", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const storedToken =
              await prisma.refreshToken.findFirstOrThrow({
                where: {
                  userId: fixture.user.id,
                  familyId: result.sessionId,
                },
              });

            expect(storedToken.tokenHash).toBe(
              hashRefreshToken(
                result.tokens.refreshToken
              )
            );

            expect(storedToken.tokenHash).not.toBe(
              result.tokens.refreshToken
            );

            expect(storedToken).not.toHaveProperty(
              "refreshToken"
            );
          }
        );
      });

      it("should persist the correct session expiration", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const beforeLogin = Date.now();

            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const afterLogin = Date.now();

            const storedToken =
              await prisma.refreshToken.findFirstOrThrow({
                where: {
                  userId: fixture.user.id,
                  familyId: result.sessionId,
                },
              });

            const ttlMilliseconds =
              env.REFRESH_TOKEN_TTL_SECONDS * 1000;

            expect(
              storedToken.expiresAt.getTime()
            ).toBeGreaterThanOrEqual(
              beforeLogin + ttlMilliseconds
            );

            expect(
              storedToken.expiresAt.getTime()
            ).toBeLessThanOrEqual(
              afterLogin + ttlMilliseconds
            );

            expect(storedToken.expiresAt).toEqual(
              result.tokens.refreshTokenExpiresAt
            );
          }
        );
      });

      it("should persist an active and unrotated refresh token", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const storedToken =
              await prisma.refreshToken.findFirstOrThrow({
                where: {
                  userId: fixture.user.id,
                  familyId: result.sessionId,
                },
              });

            expect(storedToken.revokedAt).toBeNull();

            expect(
              storedToken.revocationReason
            ).toBeNull();

            expect(
              storedToken.replacedByTokenId
            ).toBeNull();

            expect(storedToken.lastUsedAt).toBeNull();

            expect(storedToken.familyId).toBe(
              result.sessionId
            );

            expect(storedToken.id).not.toBe(
              result.sessionId
            );
          }
        );
      });
    });

    // ==========================================
    // 3. Invalid Login Rejection
    // ==========================================

    describe("Invalid login rejection", () => {
      it("should reject an incorrect password without creating a session", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            await expect(
              login({
                email: fixture.user.email,
                password: "IncorrectPassword@123",
              })
            ).rejects.toMatchObject(
              INVALID_CREDENTIALS_ERROR
            );

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              })
            ).toBe(0);
          }
        );
      });

      it("should reject unknown user accounts", async () => {
        await expect(
          login({
            email: `unknown-${randomUUID()}@worksphere.example`,
            password: "UnknownPassword@123",
          })
        ).rejects.toMatchObject(
          INVALID_CREDENTIALS_ERROR
        );
      });

      it("should reject inactive users without creating sessions", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            await expect(
              login({
                email: fixture.user.email,
                password: fixture.password,
              })
            ).rejects.toMatchObject(
              INVALID_CREDENTIALS_ERROR
            );

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              })
            ).toBe(0);
          },
          {
            isActive: false,
          }
        );
      });

      it("should reject malformed login input", async () => {
        await expect(
          login({
            email: "invalid-email",
            password: "",
          })
        ).rejects.toMatchObject({
          statusCode: 400,
          code: "INVALID_LOGIN_INPUT",
        });
      });

      it("should reject outdated credentials after a password change", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const newPassword =
              "UpdatedWorkSphere@456";

            const newPasswordHash =
              await hashPassword(newPassword);

            await prisma.user.update({
              where: {
                id: fixture.user.id,
              },
              data: {
                passwordHash: newPasswordHash,
              },
            });

            await expect(
              login({
                email: fixture.user.email,
                password: fixture.password,
              })
            ).rejects.toMatchObject(
              INVALID_CREDENTIALS_ERROR
            );

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              })
            ).toBe(0);

            const result = await login({
              email: fixture.user.email,
              password: newPassword,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              })
            ).toBe(1);
          }
        );
      });
    });

    // ==========================================
    // 4. Session Isolation and Integrity
    // ==========================================

    describe("Session isolation and integrity", () => {
      it("should create independent session families for repeated logins", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const input = {
              email: fixture.user.email,
              password: fixture.password,
            };

            const first = await login(input);

            const second = await login(input);

            expect(first.sessionId).not.toBe(
              second.sessionId
            );

            expect(
              first.tokens.refreshToken
            ).not.toBe(
              second.tokens.refreshToken
            );

            expect(
              first.tokens.accessToken
            ).not.toBe(
              second.tokens.accessToken
            );

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                  revokedAt: null,
                },
              })
            ).toBe(2);
          }
        );
      });

      it("should isolate sessions belonging to different users", async () => {
        await withCommittedAuthUserFixture(
          async (firstFixture) => {
            await withCommittedAuthUserFixture(
              async (secondFixture) => {
                const first = await login({
                  email: firstFixture.user.email,
                  password: firstFixture.password,
                });

                const second = await login({
                  email: secondFixture.user.email,
                  password: secondFixture.password,
                });

                expect(first.sessionId).not.toBe(
                  second.sessionId
                );

                const firstToken =
                  await prisma.refreshToken.findFirstOrThrow({
                    where: {
                      familyId: first.sessionId,
                    },
                  });

                const secondToken =
                  await prisma.refreshToken.findFirstOrThrow({
                    where: {
                      familyId: second.sessionId,
                    },
                  });

                expect(firstToken.userId).toBe(
                  firstFixture.user.id
                );

                expect(secondToken.userId).toBe(
                  secondFixture.user.id
                );

                const crossUserSession =
                  await findActiveSession({
                    userId: firstFixture.user.id,
                    familyId: second.sessionId,
                    currentTime: new Date(),
                  });

                expect(crossUserSession).toBeNull();
              }
            );
          }
        );
      });

      it("should make a committed login session available for active session lookup", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const session =
              await findActiveSession({
                userId: fixture.user.id,
                familyId: result.sessionId,
                currentTime: new Date(),
              });

            expect(session).not.toBeNull();

            expect(session?.userId).toBe(
              fixture.user.id
            );

            expect(session?.familyId).toBe(
              result.sessionId
            );

            expect(session?.user).not.toHaveProperty(
              "passwordHash"
            );
          }
        );
      });

      it("should preserve the stored password hash during login", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const storedUser =
              await prisma.user.findUniqueOrThrow({
                where: {
                  id: fixture.user.id,
                },
              });

            expect(storedUser.passwordHash).toBe(
              fixture.passwordHash
            );

            expect(storedUser.isActive).toBe(true);
          }
        );
      });

      it("should preserve existing sessions after a failed login", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await login({
              email: fixture.user.email,
              password: fixture.password,
            });

            const beforeFailure =
              await prisma.refreshToken.findMany({
                where: {
                  userId: fixture.user.id,
                },
                orderBy: {
                  id: "asc",
                },
              });

            await expect(
              login({
                email: fixture.user.email,
                password: "IncorrectPassword@123",
              })
            ).rejects.toMatchObject(
              INVALID_CREDENTIALS_ERROR
            );

            const afterFailure =
              await prisma.refreshToken.findMany({
                where: {
                  userId: fixture.user.id,
                },
                orderBy: {
                  id: "asc",
                },
              });

            expect(afterFailure).toEqual(
              beforeFailure
            );

            const session =
              await findActiveSession({
                userId: fixture.user.id,
                familyId: result.sessionId,
                currentTime: new Date(),
              });

            expect(session).not.toBeNull();
          }
        );
      });
    });
  }
);