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
  createAuthTokenFixture,
  withCommittedAuthFixture,
} from "./helpers/auth-fixtures.helper";

import {
  refresh,
} from "../../src/modules/auth/services/refresh.service";

import {
  hashRefreshToken,
} from "../../src/modules/auth/utils/refresh-token.util";

import {
  findActiveSession,
} from "../../src/modules/auth/repositories/refresh-token.repository";

import {
  AUTH_REVOCATION_REASON,
} from "../../src/modules/auth/types/auth-repository.types";

describe("Authentication Token Reuse Service", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  /**
   * Test 1:
   * Verify successful production service rotation.
   */
  it("should rotate an active refresh token", async () => {
    await withCommittedAuthFixture(
      async (fixture) => {
        const result = await refresh({
          refreshToken: fixture.refreshToken,
        });

        expect(result.sessionId).toBe(
          fixture.familyId
        );

        expect(result.user.id).toBe(
          fixture.user.id
        );

        expect(result.user).not.toHaveProperty(
          "passwordHash"
        );

        expect(
          result.tokens.refreshToken
        ).not.toBe(fixture.refreshToken);

        expect(
          result.tokens.accessToken
        ).toBeTruthy();

        expect(result.tokens.tokenType).toBe(
          "Bearer"
        );

        expect(
          result.tokens.refreshTokenExpiresAt.getTime()
        ).toBeLessThanOrEqual(
          fixture.expiresAt.getTime()
        );

        const original =
          await prisma.refreshToken.findUniqueOrThrow({
            where: {
              id: fixture.token.id,
            },
          });

        const replacement =
          await prisma.refreshToken.findUniqueOrThrow({
            where: {
              tokenHash: hashRefreshToken(
                result.tokens.refreshToken
              ),
            },
          });

        expect(original.revokedAt).not.toBeNull();

        expect(original.revocationReason).toBe(
          AUTH_REVOCATION_REASON.ROTATED
        );

        expect(original.replacedByTokenId).toBe(
          replacement.id
        );

        expect(replacement.revokedAt).toBeNull();

        expect(replacement.familyId).toBe(
          fixture.familyId
        );

        expect(replacement.tokenHash).not.toBe(
          result.tokens.refreshToken
        );
      }
    );
  });

  /**
   * Test 2:
   * Reusing an old token must revoke its
   * active replacement.
   */
  it("should revoke the replacement when an old token is reused", async () => {
    await withCommittedAuthFixture(
      async (fixture) => {
        const rotated = await refresh({
          refreshToken: fixture.refreshToken,
        });

        await expect(
          refresh({
            refreshToken: fixture.refreshToken,
          })
        ).rejects.toMatchObject({
          statusCode: 401,
          code: "INVALID_REFRESH_TOKEN",
        });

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

        expect(
          replacement.revocationReason
        ).toBe(
          AUTH_REVOCATION_REASON.TOKEN_REUSE
        );
      }
    );
  });

  /**
   * Test 3:
   * Security-related revocation must commit
   * before the service throws HTTP 401.
   */
  it("should persist family revocation after returning an authentication error", async () => {
    await withCommittedAuthFixture(
      async (fixture) => {
        const rotated = await refresh({
          refreshToken: fixture.refreshToken,
        });

        await expect(
          refresh({
            refreshToken: fixture.refreshToken,
          })
        ).rejects.toMatchObject({
          statusCode: 401,
        });

        const activeSession =
          await findActiveSession({
            userId: fixture.user.id,
            familyId: fixture.familyId,
            currentTime: new Date(),
          });

        expect(activeSession).toBeNull();

        const unrevokedTokens =
          await prisma.refreshToken.count({
            where: {
              userId: fixture.user.id,
              familyId: fixture.familyId,
              revokedAt: null,
            },
          });

        expect(unrevokedTokens).toBe(0);

        await expect(
          refresh({
            refreshToken:
              rotated.tokens.refreshToken,
          })
        ).rejects.toMatchObject({
          statusCode: 401,
          code: "INVALID_REFRESH_TOKEN",
        });
      }
    );
  });

  /**
   * Test 4:
   * Repeated reuse must remain rejected
   * without changing revocation history.
   */
  it("should preserve revocation history during repeated reuse", async () => {
    await withCommittedAuthFixture(
      async (fixture) => {
        const rotated = await refresh({
          refreshToken: fixture.refreshToken,
        });

        await expect(
          refresh({
            refreshToken: fixture.refreshToken,
          })
        ).rejects.toMatchObject({
          statusCode: 401,
        });

        const replacementHash =
          hashRefreshToken(
            rotated.tokens.refreshToken
          );

        const firstRevocation =
          await prisma.refreshToken.findUniqueOrThrow({
            where: {
              tokenHash: replacementHash,
            },
          });

        for (let attempt = 0; attempt < 3; attempt++) {
          await expect(
            refresh({
              refreshToken: fixture.refreshToken,
            })
          ).rejects.toMatchObject({
            statusCode: 401,
          });
        }

        const finalRevocation =
          await prisma.refreshToken.findUniqueOrThrow({
            where: {
              tokenHash: replacementHash,
            },
          });

        expect(
          finalRevocation.revokedAt
        ).toEqual(firstRevocation.revokedAt);

        expect(
          finalRevocation.revocationReason
        ).toBe(
          AUTH_REVOCATION_REASON.TOKEN_REUSE
        );

        const original =
          await prisma.refreshToken.findUniqueOrThrow({
            where: {
              id: fixture.token.id,
            },
          });

        expect(original.revocationReason).toBe(
          AUTH_REVOCATION_REASON.ROTATED
        );
      }
    );
  });

  /**
   * Test 5:
   * Reuse detection must not revoke another
   * independent session of the same user.
   */
  it("should preserve unrelated session families", async () => {
    await withCommittedAuthFixture(
      async (fixture) => {
        const otherSession =
          await createAuthTokenFixture(
            prisma,
            fixture.user.id
          );

        await refresh({
          refreshToken: fixture.refreshToken,
        });

        await expect(
          refresh({
            refreshToken: fixture.refreshToken,
          })
        ).rejects.toMatchObject({
          statusCode: 401,
        });

        const activeOtherSession =
          await findActiveSession({
            userId: fixture.user.id,
            familyId: otherSession.familyId,
            currentTime: new Date(),
          });

        expect(
          activeOtherSession?.id
        ).toBe(otherSession.token.id);

        const otherRotation = await refresh({
          refreshToken:
            otherSession.refreshToken,
        });

        expect(otherRotation.sessionId).toBe(
          otherSession.familyId
        );
      }
    );
  });

  /**
   * Test 6:
   * Reusing the oldest token in a rotation
   * chain must revoke the latest token.
   */
  it("should detect reuse across multiple token generations", async () => {
    await withCommittedAuthFixture(
      async (fixture) => {
        const second = await refresh({
          refreshToken: fixture.refreshToken,
        });

        const third = await refresh({
          refreshToken:
            second.tokens.refreshToken,
        });

        const fourth = await refresh({
          refreshToken:
            third.tokens.refreshToken,
        });

        await expect(
          refresh({
            refreshToken: fixture.refreshToken,
          })
        ).rejects.toMatchObject({
          statusCode: 401,
        });

        const latestToken =
          await prisma.refreshToken.findUniqueOrThrow({
            where: {
              tokenHash: hashRefreshToken(
                fourth.tokens.refreshToken
              ),
            },
          });

        expect(
          latestToken.revocationReason
        ).toBe(
          AUTH_REVOCATION_REASON.TOKEN_REUSE
        );

        const familyTokens =
          await prisma.refreshToken.findMany({
            where: {
              userId: fixture.user.id,
              familyId: fixture.familyId,
            },
          });

        expect(familyTokens).toHaveLength(4);

        expect(
          familyTokens.filter(
            (token) =>
              token.revocationReason ===
              AUTH_REVOCATION_REASON.ROTATED
          )
        ).toHaveLength(3);

        expect(
          familyTokens.every(
            (token) => token.revokedAt !== null
          )
        ).toBe(true);
      }
    );
  });

  /**
   * Test 7:
   * Concurrent requests using the same token
   * must not create multiple replacements.
   */
  it("should serialize concurrent refresh requests and revoke the reused family", async () => {
    await withCommittedAuthFixture(
      async (fixture) => {
        const results =
          await Promise.allSettled([
            refresh({
              refreshToken:
                fixture.refreshToken,
            }),
            refresh({
              refreshToken:
                fixture.refreshToken,
            }),
          ]);

        const successful = results.filter(
          (result) =>
            result.status === "fulfilled"
        );

        const rejected = results.filter(
          (result) =>
            result.status === "rejected"
        );

        expect(successful).toHaveLength(1);
        expect(rejected).toHaveLength(1);

        for (const result of rejected) {
          expect(result.reason).toMatchObject({
            statusCode: 401,
            code: "INVALID_REFRESH_TOKEN",
          });
        }

        const familyTokens =
          await prisma.refreshToken.findMany({
            where: {
              userId: fixture.user.id,
              familyId: fixture.familyId,
            },
          });

        expect(familyTokens).toHaveLength(2);

        expect(
          familyTokens.filter(
            (token) => token.revokedAt === null
          )
        ).toHaveLength(0);

        expect(
          familyTokens.filter(
            (token) =>
              token.revocationReason ===
              AUTH_REVOCATION_REASON.TOKEN_REUSE
          )
        ).toHaveLength(1);
      }
    );
  });

  /**
   * Test 8:
   * A token revoked by logout is not
   * classified as a rotated-token reuse.
   */
  it("should reject logged-out tokens without affecting other sessions", async () => {
    await withCommittedAuthFixture(
      async (fixture) => {
        const otherSession =
          await createAuthTokenFixture(
            prisma,
            fixture.user.id
          );

        await prisma.refreshToken.update({
          where: {
            id: fixture.token.id,
          },
          data: {
            revokedAt: new Date(),
            revocationReason:
              AUTH_REVOCATION_REASON.LOGOUT,
          },
        });

        await expect(
          refresh({
            refreshToken: fixture.refreshToken,
          })
        ).rejects.toMatchObject({
          statusCode: 401,
          code: "INVALID_REFRESH_TOKEN",
        });

        const original =
          await prisma.refreshToken.findUniqueOrThrow({
            where: {
              id: fixture.token.id,
            },
          });

        expect(original.revocationReason).toBe(
          AUTH_REVOCATION_REASON.LOGOUT
        );

        const activeOtherSession =
          await findActiveSession({
            userId: fixture.user.id,
            familyId: otherSession.familyId,
            currentTime: new Date(),
          });

        expect(
          activeOtherSession?.id
        ).toBe(otherSession.token.id);
      }
    );
  });
});