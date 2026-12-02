import { randomUUID } from "node:crypto";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

// ==========================================
// Database Helpers
// ==========================================

import {
  prisma,
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

import {
  withTestTransaction,
} from "./helpers/fixtures.helper";

import {
  createAuthUserFixture,
  createAuthTokenFixture,
  withAuthTestFixture,
  withCommittedAuthFixture,
} from "./helpers/auth-fixtures.helper";

// ==========================================
// Authentication Repository
// ==========================================

import {
  createRefreshToken,
  findRefreshTokenByHash,
  findRefreshTokenById,
} from "../../src/modules/auth/repositories/refresh-token.repository";

import {
  generateRefreshToken,
  verifyRefreshTokenHash,
} from "../../src/modules/auth/utils/refresh-token.util";

// ==========================================
// PostgreSQL Refresh Token Repository Tests
// ==========================================

describe(
  "PostgreSQL Authentication Refresh Token Repository Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ========================================
    // 1. Create Refresh Token
    // ========================================

    describe("createRefreshToken", () => {
      it("should create a refresh token for an existing user", async () => {
        await withTestTransaction(async (tx) => {
          const fixture =
            await createAuthUserFixture(tx);

          const generated =
            generateRefreshToken();

          const familyId = randomUUID();

          const result =
            await createRefreshToken(
              {
                userId: fixture.user.id,
                familyId,
                tokenHash: generated.tokenHash,
                expiresAt: generated.expiresAt,
              },
              tx
            );

          expect(result.id).toBeTruthy();

          expect(result.userId).toBe(
            fixture.user.id
          );

          expect(result.familyId).toBe(
            familyId
          );

          expect(result.tokenHash).toBe(
            generated.tokenHash
          );

          expect(result.expiresAt).toEqual(
            generated.expiresAt
          );
        });
      });

      it("should initialize token lifecycle fields correctly", async () => {
        await withTestTransaction(async (tx) => {
          const fixture =
            await createAuthUserFixture(tx);

          const generated =
            generateRefreshToken();

          const result =
            await createRefreshToken(
              {
                userId: fixture.user.id,
                familyId: randomUUID(),
                tokenHash: generated.tokenHash,
                expiresAt: generated.expiresAt,
              },
              tx
            );

          expect(result.revokedAt).toBeNull();

          expect(result.lastUsedAt).toBeNull();

          expect(
            result.replacedByTokenId
          ).toBeNull();

          expect(
            result.revocationReason
          ).toBeNull();

          expect(result.createdAt).toBeInstanceOf(
            Date
          );
        });
      });

      it("should persist the token hash without storing the raw token", async () => {
        await withTestTransaction(async (tx) => {
          const fixture =
            await createAuthUserFixture(tx);

          const generated =
            generateRefreshToken();

          const result =
            await createRefreshToken(
              {
                userId: fixture.user.id,
                familyId: randomUUID(),
                tokenHash: generated.tokenHash,
                expiresAt: generated.expiresAt,
              },
              tx
            );

          const stored =
            await tx.refreshToken.findUnique({
              where: {
                id: result.id,
              },
            });

          expect(stored).not.toBeNull();

          expect(stored?.tokenHash).toBe(
            generated.tokenHash
          );

          expect(stored?.tokenHash).not.toBe(
            generated.refreshToken
          );

          expect(
            verifyRefreshTokenHash(
              generated.refreshToken,
              stored!.tokenHash
            )
          ).toBe(true);

          expect(stored).not.toHaveProperty(
            "refreshToken"
          );
        });
      });

      it("should support multiple independent token families", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const generated =
              generateRefreshToken();

            const familyId = randomUUID();

            const result =
              await createRefreshToken(
                {
                  userId: fixture.user.id,
                  familyId,
                  tokenHash:
                    generated.tokenHash,
                  expiresAt:
                    generated.expiresAt,
                },
                tx
              );

            expect(result.userId).toBe(
              fixture.user.id
            );

            expect(result.familyId).not.toBe(
              fixture.familyId
            );

            expect(result.id).not.toBe(
              fixture.token.id
            );

            const count =
              await tx.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              });

            expect(count).toBe(2);
          }
        );
      });

      it("should reject duplicate token hashes", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await expect(
              createRefreshToken({
                userId: fixture.user.id,
                familyId: randomUUID(),
                tokenHash: fixture.tokenHash,
                expiresAt: fixture.expiresAt,
              })
            ).rejects.toMatchObject({
              code: "P2002",
            });

            const count =
              await prisma.refreshToken.count({
                where: {
                  tokenHash: fixture.tokenHash,
                },
              });

            expect(count).toBe(1);
          }
        );
      });

      it("should reject tokens for nonexistent users", async () => {
        const generated =
          generateRefreshToken();

        await expect(
          createRefreshToken({
            userId: randomUUID(),
            familyId: randomUUID(),
            tokenHash: generated.tokenHash,
            expiresAt: generated.expiresAt,
          })
        ).rejects.toMatchObject({
          code: "P2003",
        });
      });

      it("should reject malformed token hashes", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            await expect(
              createRefreshToken(
                {
                  userId: fixture.user.id,
                  familyId: randomUUID(),
                  tokenHash: "invalid-token-hash",
                  expiresAt: fixture.expiresAt,
                },
                tx
              )
            ).rejects.toMatchObject({
              statusCode: 500,
              code: "INVALID_REFRESH_TOKEN_HASH",
            });

            const count =
              await tx.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              });

            expect(count).toBe(1);
          }
        );
      });

      it("should reject expired token creation", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const generated =
              generateRefreshToken();

            await expect(
              createRefreshToken(
                {
                  userId: fixture.user.id,
                  familyId: randomUUID(),
                  tokenHash:
                    generated.tokenHash,
                  expiresAt: new Date(
                    Date.now() - 1000
                  ),
                },
                tx
              )
            ).rejects.toMatchObject({
              statusCode: 500,
              code:
                "INVALID_REFRESH_TOKEN_EXPIRATION",
            });
          }
        );
      });

      it("should reject invalid expiration dates", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const generated =
              generateRefreshToken();

            await expect(
              createRefreshToken(
                {
                  userId: fixture.user.id,
                  familyId: randomUUID(),
                  tokenHash:
                    generated.tokenHash,
                  expiresAt: new Date(NaN),
                },
                tx
              )
            ).rejects.toMatchObject({
              statusCode: 500,
              code:
                "INVALID_REFRESH_TOKEN_EXPIRATION",
            });
          }
        );
      });

      it("should persist committed tokens across independent queries", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const generated =
              generateRefreshToken();

            const created =
              await createRefreshToken({
                userId: fixture.user.id,
                familyId: randomUUID(),
                tokenHash: generated.tokenHash,
                expiresAt: generated.expiresAt,
              });

            const stored =
              await findRefreshTokenByHash(
                generated.tokenHash
              );

            expect(stored).toEqual(created);
          }
        );
      });
    });

    // ========================================
    // 2. Find Refresh Token By Hash
    // ========================================

    describe("findRefreshTokenByHash", () => {
      it("should retrieve an existing token by its hash", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result =
              await findRefreshTokenByHash(
                fixture.tokenHash,
                tx
              );

            expect(result?.id).toBe(
              fixture.token.id
            );

            expect(result?.userId).toBe(
              fixture.user.id
            );

            expect(result?.familyId).toBe(
              fixture.familyId
            );
          }
        );
      });

      it("should return null for an unknown valid hash", async () => {
        await withTestTransaction(async (tx) => {
          const generated =
            generateRefreshToken();

          const result =
            await findRefreshTokenByHash(
              generated.tokenHash,
              tx
            );

          expect(result).toBeNull();
        });
      });

      it("should return null for malformed hashes", async () => {
        await withTestTransaction(async (tx) => {
          const result =
            await findRefreshTokenByHash(
              "invalid-hash",
              tx
            );

          expect(result).toBeNull();
        });
      });

      it("should not retrieve a token using its raw value", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result =
              await findRefreshTokenByHash(
                fixture.refreshToken,
                tx
              );

            expect(result).toBeNull();
          }
        );
      });

      it("should return the exact stored token record", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result =
              await findRefreshTokenByHash(
                fixture.tokenHash,
                tx
              );

            expect(result).toEqual({
              id: fixture.token.id,
              userId: fixture.user.id,
              familyId: fixture.familyId,
              tokenHash: fixture.tokenHash,
              replacedByTokenId: null,
              expiresAt: fixture.expiresAt,
              revokedAt: null,
              lastUsedAt: null,
              revocationReason: null,
              createdAt: fixture.token.createdAt,
            });
          }
        );
      });

      it("should distinguish tokens belonging to different users", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const otherUser =
              await createAuthUserFixture(tx);

            const otherToken =
              await createAuthTokenFixture(
                tx,
                otherUser.user.id
              );

            const first =
              await findRefreshTokenByHash(
                fixture.tokenHash,
                tx
              );

            const second =
              await findRefreshTokenByHash(
                otherToken.tokenHash,
                tx
              );

            expect(first?.userId).toBe(
              fixture.user.id
            );

            expect(second?.userId).toBe(
              otherUser.user.id
            );

            expect(first?.id).not.toBe(
              second?.id
            );
          }
        );
      });
    });

    // ========================================
    // 3. Find Refresh Token By ID
    // ========================================

    describe("findRefreshTokenById", () => {
      it("should retrieve a token using its complete identity", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result =
              await findRefreshTokenById(
                {
                  userId: fixture.user.id,
                  familyId: fixture.familyId,
                  tokenId: fixture.token.id,
                },
                tx
              );

            expect(result?.id).toBe(
              fixture.token.id
            );

            expect(result?.tokenHash).toBe(
              fixture.tokenHash
            );
          }
        );
      });

      it("should return null for a nonexistent token ID", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result =
              await findRefreshTokenById(
                {
                  userId: fixture.user.id,
                  familyId: fixture.familyId,
                  tokenId: randomUUID(),
                },
                tx
              );

            expect(result).toBeNull();
          }
        );
      });

      it("should return null for an incorrect user ID", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result =
              await findRefreshTokenById(
                {
                  userId: randomUUID(),
                  familyId: fixture.familyId,
                  tokenId: fixture.token.id,
                },
                tx
              );

            expect(result).toBeNull();
          }
        );
      });

      it("should return null for an incorrect family ID", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result =
              await findRefreshTokenById(
                {
                  userId: fixture.user.id,
                  familyId: randomUUID(),
                  tokenId: fixture.token.id,
                },
                tx
              );

            expect(result).toBeNull();
          }
        );
      });

      it("should prevent cross-user token lookup using another existing user", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const otherUser =
              await createAuthUserFixture(tx);

            const result =
              await findRefreshTokenById(
                {
                  userId: otherUser.user.id,
                  familyId: fixture.familyId,
                  tokenId: fixture.token.id,
                },
                tx
              );

            expect(result).toBeNull();
          }
        );
      });

      it("should prevent lookup across different families of the same user", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const otherToken =
              await createAuthTokenFixture(
                tx,
                fixture.user.id
              );

            const result =
              await findRefreshTokenById(
                {
                  userId: fixture.user.id,
                  familyId: otherToken.familyId,
                  tokenId: fixture.token.id,
                },
                tx
              );

            expect(result).toBeNull();

            const correctResult =
              await findRefreshTokenById(
                {
                  userId: fixture.user.id,
                  familyId: fixture.familyId,
                  tokenId: fixture.token.id,
                },
                tx
              );

            expect(correctResult?.id).toBe(
              fixture.token.id
            );
          }
        );
      });
    });
  }
);