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

import {
  claimRefreshTokenForRotation,
  createRefreshToken,
  findRefreshTokenByHash,
  findRefreshTokenById,
  findActiveSession,
  linkReplacementToken,
  revokeRefreshToken,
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

import type {
  AuthFixture,
} from "./helpers/auth-fixtures.helper";

import type {
  Prisma,
} from "../../src/generated/prisma/client";

// ==========================================
// Reusable Rotation Test Helpers
// ==========================================

function getIdentity(fixture: AuthFixture) {
  return {
    userId: fixture.user.id,
    familyId: fixture.familyId,
    tokenId: fixture.token.id,
  };
}

async function claimToken(
  tx: Prisma.TransactionClient,
  fixture: AuthFixture,
  currentTime: Date = new Date()
): Promise<boolean> {
  return claimRefreshTokenForRotation(
    {
      ...getIdentity(fixture),
      currentTime,
    },
    tx
  );
}

async function createReplacement(
  tx: Prisma.TransactionClient,
  fixture: AuthFixture
) {
  const generated = generateRefreshToken(
    fixture.expiresAt
  );

  return createRefreshToken(
    {
      userId: fixture.user.id,
      familyId: fixture.familyId,
      tokenHash: generated.tokenHash,
      expiresAt: generated.expiresAt,
    },
    tx
  );
}

// Test-only orchestration helper.
// This is not the production authentication service.

async function rotateToken(
  tx: Prisma.TransactionClient,
  fixture: AuthFixture
) {
  const claimed = await claimToken(
    tx,
    fixture
  );

  if (!claimed) {
    throw new Error(
      "Unable to claim fixture token."
    );
  }

  const replacement =
    await createReplacement(
      tx,
      fixture
    );

  const linked = await linkReplacementToken(
    {
      ...getIdentity(fixture),
      replacementTokenId: replacement.id,
    },
    tx
  );

  if (!linked) {
    throw new Error(
      "Unable to link replacement token."
    );
  }

  return replacement;
}

// ==========================================
// PostgreSQL Token Rotation Integration Tests
// ==========================================

describe(
  "PostgreSQL Authentication Token Rotation Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ========================================
    // 1. Claim Refresh Token For Rotation
    // ========================================

    describe("claimRefreshTokenForRotation", () => {
      it("should claim an active refresh token", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result = await claimToken(
              tx,
              fixture
            );

            expect(result).toBe(true);
          }
        );
      });

      it("should persist rotation timestamps and reason", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const currentTime = new Date();

            expect(
              await claimToken(
                tx,
                fixture,
                currentTime
              )
            ).toBe(true);

            const stored =
              await findRefreshTokenById(
                getIdentity(fixture),
                tx
              );

            expect(stored?.revokedAt).toEqual(
              currentTime
            );

            expect(stored?.lastUsedAt).toEqual(
              currentTime
            );

            expect(
              stored?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );

            expect(
              stored?.replacedByTokenId
            ).toBeNull();
          }
        );
      });

      it("should prevent claiming the same token twice", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await claimToken(tx, fixture)
            ).toBe(true);

            expect(
              await claimToken(tx, fixture)
            ).toBe(false);
          }
        );
      });

      it("should reject an expired token at the exact expiry boundary", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result = await claimToken(
              tx,
              fixture,
              fixture.expiresAt
            );

            expect(result).toBe(false);

            const stored =
              await findRefreshTokenById(
                getIdentity(fixture),
                tx
              );

            expect(stored?.revokedAt).toBeNull();
          }
        );
      });

      it("should reject a previously revoked token", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await revokeRefreshToken(
                {
                  ...getIdentity(fixture),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(true);

            expect(
              await claimToken(tx, fixture)
            ).toBe(false);

            const stored =
              await findRefreshTokenById(
                getIdentity(fixture),
                tx
              );

            expect(
              stored?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.LOGOUT
            );
          }
        );
      });

      it("should reject a nonexistent token ID", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result =
              await claimRefreshTokenForRotation(
                {
                  ...getIdentity(fixture),
                  tokenId: randomUUID(),
                  currentTime: new Date(),
                },
                tx
              );

            expect(result).toBe(false);
          }
        );
      });

      it("should reject an incorrect user identity", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const otherUser =
              await createAuthUserFixture(tx);

            const result =
              await claimRefreshTokenForRotation(
                {
                  ...getIdentity(fixture),
                  userId: otherUser.user.id,
                  currentTime: new Date(),
                },
                tx
              );

            expect(result).toBe(false);

            const stored =
              await findRefreshTokenById(
                getIdentity(fixture),
                tx
              );

            expect(stored?.revokedAt).toBeNull();
          }
        );
      });

      it("should reject an incorrect token family", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const result =
              await claimRefreshTokenForRotation(
                {
                  ...getIdentity(fixture),
                  familyId: randomUUID(),
                  currentTime: new Date(),
                },
                tx
              );

            expect(result).toBe(false);

            const stored =
              await findRefreshTokenById(
                getIdentity(fixture),
                tx
              );

            expect(stored?.revokedAt).toBeNull();
          }
        );
      });
    });

    // ========================================
    // 2. Link Replacement Token
    // ========================================

    describe("linkReplacementToken", () => {
      it("should link a replacement token in the same family", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await claimToken(tx, fixture)
            ).toBe(true);

            const replacement =
              await createReplacement(
                tx,
                fixture
              );

            const linked =
              await linkReplacementToken(
                {
                  ...getIdentity(fixture),
                  replacementTokenId:
                    replacement.id,
                },
                tx
              );

            expect(linked).toBe(true);

            const stored =
              await findRefreshTokenById(
                getIdentity(fixture),
                tx
              );

            expect(
              stored?.replacedByTokenId
            ).toBe(replacement.id);
          }
        );
      });

      it("should reject linking an unclaimed token", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const replacement =
              await createReplacement(
                tx,
                fixture
              );

            const linked =
              await linkReplacementToken(
                {
                  ...getIdentity(fixture),
                  replacementTokenId:
                    replacement.id,
                },
                tx
              );

            expect(linked).toBe(false);
          }
        );
      });

      it("should reject linking a token revoked for logout", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await revokeRefreshToken(
                {
                  ...getIdentity(fixture),
                  revokedAt: new Date(),
                  reason:
                    AUTH_REVOCATION_REASON.LOGOUT,
                },
                tx
              )
            ).toBe(true);

            const replacement =
              await createReplacement(
                tx,
                fixture
              );

            const linked =
              await linkReplacementToken(
                {
                  ...getIdentity(fixture),
                  replacementTokenId:
                    replacement.id,
                },
                tx
              );

            expect(linked).toBe(false);
          }
        );
      });

      it("should prevent overwriting an existing replacement link", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const first =
              await rotateToken(tx, fixture);

            const second =
              await createReplacement(
                tx,
                fixture
              );

            const linked =
              await linkReplacementToken(
                {
                  ...getIdentity(fixture),
                  replacementTokenId:
                    second.id,
                },
                tx
              );

            expect(linked).toBe(false);

            const stored =
              await findRefreshTokenById(
                getIdentity(fixture),
                tx
              );

            expect(
              stored?.replacedByTokenId
            ).toBe(first.id);
          }
        );
      });

      it("should reject self-referencing replacement tokens", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            expect(
              await claimToken(tx, fixture)
            ).toBe(true);

            await expect(
              linkReplacementToken(
                {
                  ...getIdentity(fixture),
                  replacementTokenId:
                    fixture.token.id,
                },
                tx
              )
            ).rejects.toMatchObject({
              statusCode: 500,
              code:
                "INVALID_REFRESH_TOKEN_REPLACEMENT",
            });
          }
        );
      });

      it("should reject a nonexistent replacement through the foreign key constraint", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await expect(
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  expect(
                    await claimToken(
                      tx,
                      fixture
                    )
                  ).toBe(true);

                  return linkReplacementToken(
                    {
                      ...getIdentity(fixture),
                      replacementTokenId:
                        randomUUID(),
                    },
                    tx
                  );
                }
              )
            ).rejects.toMatchObject({
              code: "P2003",
            });

            const stored =
              await findRefreshTokenById(
                getIdentity(fixture)
              );

            expect(stored?.revokedAt).toBeNull();

            expect(
              stored?.replacedByTokenId
            ).toBeNull();
          }
        );
      });

      it("should reject replacement tokens belonging to another family", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const otherToken =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            await expect(
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  expect(
                    await claimToken(
                      tx,
                      fixture
                    )
                  ).toBe(true);

                  return linkReplacementToken(
                    {
                      ...getIdentity(fixture),
                      replacementTokenId:
                        otherToken.token.id,
                    },
                    tx
                  );
                }
              )
            ).rejects.toMatchObject({
              code: "P2003",
            });

            const stored =
              await findRefreshTokenById(
                getIdentity(fixture)
              );

            expect(stored?.revokedAt).toBeNull();
          }
        );
      });

      it("should reject replacement tokens belonging to another user", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await withCommittedAuthFixture(
              async (otherFixture) => {
                // Use the same family ID to isolate
                // the user ownership constraint.

                const otherToken =
                  await createAuthTokenFixture(
                    prisma,
                    otherFixture.user.id,
                    {
                      familyId:
                        fixture.familyId,
                    }
                  );

                await expect(
                  withUserAuthTransaction(
                    fixture.user.id,
                    async (tx) => {
                      expect(
                        await claimToken(
                          tx,
                          fixture
                        )
                      ).toBe(true);

                      return linkReplacementToken(
                        {
                          ...getIdentity(fixture),
                          replacementTokenId:
                            otherToken.token.id,
                        },
                        tx
                      );
                    }
                  )
                ).rejects.toMatchObject({
                  code: "P2003",
                });

                const stored =
                  await findRefreshTokenById(
                    getIdentity(fixture)
                  );

                expect(
                  stored?.revokedAt
                ).toBeNull();
              }
            );
          }
        );
      });
    });

    // ========================================
    // 3. Complete Token Rotation Lifecycle
    // ========================================

    describe("Token Rotation Lifecycle", () => {
      it("should preserve the original token and activate its replacement", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const replacement =
              await rotateToken(tx, fixture);

            const original =
              await findRefreshTokenByHash(
                fixture.tokenHash,
                tx
              );

            expect(original).not.toBeNull();

            expect(
              original?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );

            expect(
              original?.replacedByTokenId
            ).toBe(replacement.id);

            expect(replacement.revokedAt).toBeNull();

            expect(replacement.familyId).toBe(
              fixture.familyId
            );

            expect(replacement.userId).toBe(
              fixture.user.id
            );

            expect(replacement.tokenHash).not.toBe(
              fixture.tokenHash
            );
          }
        );
      });

      it("should preserve the absolute session expiration deadline", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const replacement =
              await rotateToken(tx, fixture);

            expect(
              replacement.expiresAt
            ).toEqual(
              fixture.expiresAt
            );
          }
        );
      });

      it("should return the replacement as the active session token", async () => {
        await withAuthTestFixture(
          async (tx, fixture) => {
            const replacement =
              await rotateToken(tx, fixture);

            const session =
              await findActiveSession(
                {
                  userId: fixture.user.id,
                  familyId: fixture.familyId,
                  currentTime: new Date(),
                },
                tx
              );

            expect(session?.id).toBe(
              replacement.id
            );

            expect(session?.id).not.toBe(
              fixture.token.id
            );

            expect(session?.familyId).toBe(
              fixture.familyId
            );

            expect(session?.user.id).toBe(
              fixture.user.id
            );

            expect(
              session?.user
            ).not.toHaveProperty(
              "passwordHash"
            );
          }
        );
      });

      it("should commit a rotated token chain and clean up all fixture records", async () => {
        const identity =
          await withCommittedAuthFixture(
            async (fixture) => {
              const replacement =
                await withUserAuthTransaction(
                  fixture.user.id,
                  async (tx) => {
                    return rotateToken(
                      tx,
                      fixture
                    );
                  }
                );

              const original =
                await findRefreshTokenById(
                  getIdentity(fixture)
                );

              expect(
                original?.replacedByTokenId
              ).toBe(replacement.id);

              expect(
                original?.revokedAt
              ).toBeInstanceOf(Date);

              const active =
                await findActiveSession({
                  userId: fixture.user.id,
                  familyId: fixture.familyId,
                  currentTime: new Date(),
                });

              expect(active?.id).toBe(
                replacement.id
              );

              return {
                userId: fixture.user.id,
                originalId: fixture.token.id,
                replacementId: replacement.id,
              };
            }
          );

        expect(
          await prisma.user.findUnique({
            where: {
              id: identity.userId,
            },
          })
        ).toBeNull();

        expect(
          await prisma.refreshToken.count({
            where: {
              id: {
                in: [
                  identity.originalId,
                  identity.replacementId,
                ],
              },
            },
          })
        ).toBe(0);
      });
    });
  }
);