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
  createAuthTokenFixture,
  withCommittedAuthFixture,
} from "./helpers/auth-fixtures.helper";

import type {
  AuthFixture,
} from "./helpers/auth-fixtures.helper";

import type {
  Prisma,
} from "../../src/generated/prisma/client";

import {
  withAuthTransaction,
  withUserAuthTransaction,
  lockAuthUser,
} from "../../src/modules/auth/utils/auth-transaction.util";

import {
  findUserByEmail,
  updatePasswordHash,
} from "../../src/modules/auth/repositories/user.repository";

import {
  createRefreshToken,
  findRefreshTokenById,
  findRefreshTokenByHash,
  findActiveSession,
  claimRefreshTokenForRotation,
  linkReplacementToken,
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
  hashPassword,
} from "../../src/modules/auth/utils/password.util";

import {
  AppError,
} from "../../src/errors/AppError";

// ==========================================
// 1. Transaction Test Helpers
// ==========================================

function sessionIdentity(fixture: AuthFixture) {
  return {
    userId: fixture.user.id,
    familyId: fixture.familyId,
  };
}

function tokenIdentity(fixture: AuthFixture) {
  return {
    ...sessionIdentity(fixture),
    tokenId: fixture.token.id,
  };
}

async function getOriginalToken(
  fixture: AuthFixture
) {
  return findRefreshTokenById(
    tokenIdentity(fixture)
  );
}

async function getSession(
  fixture: AuthFixture
) {
  return findActiveSession({
    ...sessionIdentity(fixture),
    currentTime: new Date(),
  });
}

async function claimOriginal(
  tx: Prisma.TransactionClient,
  fixture: AuthFixture
) {
  const claimed =
    await claimRefreshTokenForRotation(
      {
        ...tokenIdentity(fixture),
        currentTime: new Date(),
      },
      tx
    );

  if (!claimed) {
    throw new Error(
      "Unable to claim fixture token."
    );
  }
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
      ...sessionIdentity(fixture),
      tokenHash: generated.tokenHash,
      expiresAt: generated.expiresAt,
    },
    tx
  );
}

// Test-only rotation orchestration.

async function rotateFixtureToken(
  tx: Prisma.TransactionClient,
  fixture: AuthFixture
) {
  await claimOriginal(tx, fixture);

  const replacement =
    await createReplacement(tx, fixture);

  const linked =
    await linkReplacementToken(
      {
        ...tokenIdentity(fixture),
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

async function expectOriginalUnchanged(
  fixture: AuthFixture
) {
  const original =
    await getOriginalToken(fixture);

  expect(original).not.toBeNull();
  expect(original?.revokedAt).toBeNull();
  expect(original?.lastUsedAt).toBeNull();
  expect(original?.revocationReason).toBeNull();
  expect(original?.replacedByTokenId).toBeNull();

  const session = await getSession(fixture);

  expect(session?.id).toBe(
    fixture.token.id
  );
}

// ==========================================
// 2. PostgreSQL Authentication Transactions
// ==========================================

describe(
  "PostgreSQL Authentication Transaction Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ======================================
    // 3. Transaction Commit
    // ======================================

    describe("Transaction Commit", () => {
      it("should commit refresh token creation", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const generated =
              generateRefreshToken();

            const created =
              await withAuthTransaction(
                async (tx) => {
                  return createRefreshToken(
                    {
                      userId: fixture.user.id,
                      familyId: randomUUID(),
                      tokenHash:
                        generated.tokenHash,
                      expiresAt:
                        generated.expiresAt,
                    },
                    tx
                  );
                }
              );

            const stored =
              await findRefreshTokenByHash(
                generated.tokenHash
              );

            expect(stored).toEqual(created);
          }
        );
      });

      it("should commit all token rotation operations atomically", async () => {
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

            const original =
              await getOriginalToken(fixture);

            expect(
              original?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );

            expect(
              original?.replacedByTokenId
            ).toBe(replacement.id);

            const active =
              await getSession(fixture);

            expect(active?.id).toBe(
              replacement.id
            );

            expect(
              await prisma.refreshToken.count({
                where: {
                  ...sessionIdentity(fixture),
                },
              })
            ).toBe(2);
          }
        );
      });

      it("should commit password changes and session revocation together", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            const newPasswordHash =
              await hashPassword(
                "Transaction-New-Password@123"
              );

            const result =
              await withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  const updated =
                    await updatePasswordHash(
                      {
                        userId: fixture.user.id,
                        currentPasswordHash:
                          fixture.passwordHash,
                        newPasswordHash,
                      },
                      tx
                    );

                  if (!updated) {
                    throw new Error(
                      "Password update failed."
                    );
                  }

                  return revokeAllUserSessions(
                    {
                      userId: fixture.user.id,
                      revokedAt: new Date(),
                      reason:
                        AUTH_REVOCATION_REASON.PASSWORD_CHANGED,
                    },
                    tx
                  );
                }
              );

            expect(result).toBe(2);

            const storedUser =
              await findUserByEmail(
                fixture.user.email
              );

            expect(
              storedUser?.passwordHash
            ).toBe(newPasswordHash);

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                  revokedAt: null,
                },
              })
            ).toBe(0);

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                  revocationReason:
                    AUTH_REVOCATION_REASON.PASSWORD_CHANGED,
                },
              })
            ).toBe(2);
          }
        );
      });

      it("should commit account disabling and session revocation together", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await withUserAuthTransaction(
              fixture.user.id,
              async (tx) => {
                await tx.user.update({
                  where: {
                    id: fixture.user.id,
                  },
                  data: {
                    isActive: false,
                  },
                });

                const count =
                  await revokeAllUserSessions(
                    {
                      userId: fixture.user.id,
                      revokedAt: new Date(),
                      reason:
                        AUTH_REVOCATION_REASON.ACCOUNT_DISABLED,
                    },
                    tx
                  );

                expect(count).toBe(1);
              }
            );

            const storedUser =
              await findUserByEmail(
                fixture.user.email
              );

            expect(
              storedUser?.isActive
            ).toBe(false);

            const storedToken =
              await getOriginalToken(fixture);

            expect(
              storedToken?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ACCOUNT_DISABLED
            );

            expect(
              await getSession(fixture)
            ).toBeNull();
          }
        );
      });
    });

    // ======================================
    // 4. Transaction Rollback
    // ======================================

    describe("Transaction Rollback", () => {
      it("should roll back token creation after a callback failure", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const generated =
              generateRefreshToken();

            const failure =
              new Error("Simulated creation failure");

            await expect(
              withAuthTransaction(
                async (tx) => {
                  await createRefreshToken(
                    {
                      userId: fixture.user.id,
                      familyId: randomUUID(),
                      tokenHash:
                        generated.tokenHash,
                      expiresAt:
                        generated.expiresAt,
                    },
                    tx
                  );

                  throw failure;
                }
              )
            ).rejects.toBe(failure);

            expect(
              await findRefreshTokenByHash(
                generated.tokenHash
              )
            ).toBeNull();

            await expectOriginalUnchanged(
              fixture
            );
          }
        );
      });

      it("should roll back an original token claim when rotation fails", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await expect(
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  await claimOriginal(
                    tx,
                    fixture
                  );

                  throw new Error(
                    "Simulated claim failure"
                  );
                }
              )
            ).rejects.toThrow(
              "Simulated claim failure"
            );

            await expectOriginalUnchanged(
              fixture
            );
          }
        );
      });

      it("should roll back both the claim and replacement creation", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const generated =
              generateRefreshToken(
                fixture.expiresAt
              );

            await expect(
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  await claimOriginal(
                    tx,
                    fixture
                  );

                  await createRefreshToken(
                    {
                      ...sessionIdentity(fixture),
                      tokenHash:
                        generated.tokenHash,
                      expiresAt:
                        generated.expiresAt,
                    },
                    tx
                  );

                  throw new Error(
                    "Simulated replacement failure"
                  );
                }
              )
            ).rejects.toThrow(
              "Simulated replacement failure"
            );

            await expectOriginalUnchanged(
              fixture
            );

            expect(
              await findRefreshTokenByHash(
                generated.tokenHash
              )
            ).toBeNull();
          }
        );
      });

      it("should roll back a complete rotation when a later operation fails", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            let replacementId = "";

            await expect(
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  const replacement =
                    await rotateFixtureToken(
                      tx,
                      fixture
                    );

                  replacementId =
                    replacement.id;

                  throw new Error(
                    "Simulated post-rotation failure"
                  );
                }
              )
            ).rejects.toThrow(
              "Simulated post-rotation failure"
            );

            expect(
              replacementId
            ).not.toBe("");

            await expectOriginalUnchanged(
              fixture
            );

            expect(
              await findRefreshTokenById({
                ...sessionIdentity(fixture),
                tokenId: replacementId,
              })
            ).toBeNull();

            expect(
              await prisma.refreshToken.count({
                where: {
                  ...sessionIdentity(fixture),
                },
              })
            ).toBe(1);
          }
        );
      });

      it("should roll back password changes and session revocation together", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const newPasswordHash =
              await hashPassword(
                "Rollback-New-Password@123"
              );

            await expect(
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  expect(
                    await updatePasswordHash(
                      {
                        userId: fixture.user.id,
                        currentPasswordHash:
                          fixture.passwordHash,
                        newPasswordHash,
                      },
                      tx
                    )
                  ).toBe(true);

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
                  ).toBe(1);

                  throw new Error(
                    "Simulated password change failure"
                  );
                }
              )
            ).rejects.toThrow(
              "Simulated password change failure"
            );

            const storedUser =
              await findUserByEmail(
                fixture.user.email
              );

            expect(
              storedUser?.passwordHash
            ).toBe(fixture.passwordHash);

            await expectOriginalUnchanged(
              fixture
            );
          }
        );
      });

      it("should roll back family revocation when an authentication error is thrown inside the transaction", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await expect(
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  expect(
                    await revokeTokenFamily(
                      {
                        ...sessionIdentity(fixture),
                        revokedAt: new Date(),
                        reason:
                          AUTH_REVOCATION_REASON.TOKEN_REUSE,
                      },
                      tx
                    )
                  ).toBe(1);

                  throw new AppError(
                    "Simulated authentication failure",
                    401,
                    "TEST_AUTH_FAILURE"
                  );
                }
              )
            ).rejects.toMatchObject({
              statusCode: 401,
              code: "TEST_AUTH_FAILURE",
            });

            await expectOriginalUnchanged(
              fixture
            );
          }
        );
      });
    });

    // ======================================
    // 5. User Locking and Validation
    // ======================================

    describe("User Locking and Validation", () => {
      it("should lock and return an existing active user", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const result =
              await withAuthTransaction(
                async (tx) => {
                  return lockAuthUser(
                    fixture.user.id,
                    tx
                  );
                }
              );

            expect(result).toEqual({
              id: fixture.user.id,
              isActive: true,
            });
          }
        );
      });

      it("should return null when locking a nonexistent user", async () => {
        const result =
          await withAuthTransaction(
            async (tx) => {
              return lockAuthUser(
                randomUUID(),
                tx
              );
            }
          );

        expect(result).toBeNull();
      });

      it("should reject a missing user without executing the callback", async () => {
        let callbackExecuted = false;

        await expect(
          withUserAuthTransaction(
            randomUUID(),
            async () => {
              callbackExecuted = true;
            }
          )
        ).rejects.toMatchObject({
          statusCode: 401,
          code:
            "INVALID_AUTHENTICATION_CREDENTIALS",
        });

        expect(
          callbackExecuted
        ).toBe(false);
      });

      it("should expose inactive user status to the transaction callback", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await prisma.user.update({
              where: {
                id: fixture.user.id,
              },
              data: {
                isActive: false,
              },
            });

            const result =
              await withUserAuthTransaction(
                fixture.user.id,
                async (_tx, user) => {
                  return user;
                }
              );

            expect(result).toEqual({
              id: fixture.user.id,
              isActive: false,
            });
          }
        );
      });
    });

    // ======================================
    // 6. Database Constraint Failure Recovery
    // ======================================

    describe("Database Constraint Failure Recovery", () => {
      it("should roll back rotation when replacement creation violates token hash uniqueness", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await expect(
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  await claimOriginal(
                    tx,
                    fixture
                  );

                  return createRefreshToken(
                    {
                      ...sessionIdentity(fixture),
                      tokenHash:
                        fixture.tokenHash,
                      expiresAt:
                        fixture.expiresAt,
                    },
                    tx
                  );
                }
              )
            ).rejects.toMatchObject({
              code: "P2002",
            });

            await expectOriginalUnchanged(
              fixture
            );

            expect(
              await prisma.refreshToken.count({
                where: {
                  ...sessionIdentity(fixture),
                },
              })
            ).toBe(1);
          }
        );
      });

      it("should recover successfully after a failed database transaction", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await expect(
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) => {
                  await claimOriginal(
                    tx,
                    fixture
                  );

                  return linkReplacementToken(
                    {
                      ...tokenIdentity(fixture),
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

            await expectOriginalUnchanged(
              fixture
            );

            // A new transaction should succeed
            // after the previous one rolled back.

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

            const original =
              await getOriginalToken(fixture);

            expect(
              original?.replacedByTokenId
            ).toBe(replacement.id);

            expect(
              original?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );

            const active =
              await getSession(fixture);

            expect(active?.id).toBe(
              replacement.id
            );
          }
        );
      });
    });
  }
);