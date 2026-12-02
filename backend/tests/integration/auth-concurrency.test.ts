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
} from "../../src/modules/auth/utils/auth-transaction.util";

import {
  claimRefreshTokenForRotation,
  createRefreshToken,
  linkReplacementToken,
  findRefreshTokenById,
  findActiveSession,
  revokeTokenFamily,
  revokeAllUserSessions,
} from "../../src/modules/auth/repositories/refresh-token.repository";

import {
  findUserByEmail,
  updatePasswordHash,
} from "../../src/modules/auth/repositories/user.repository";

import {
  AUTH_REVOCATION_REASON,
} from "../../src/modules/auth/types/auth-repository.types";

import {
  generateRefreshToken,
} from "../../src/modules/auth/utils/refresh-token.util";

import {
  hashPassword,
} from "../../src/modules/auth/utils/password.util";

// ==========================================
// 1. Reusable Concurrency Helpers
// ==========================================

function createGate() {
  let release!: () => void;

  const promise = new Promise<void>(
    (resolve) => {
      release = resolve;
    }
  );

  return {
    promise,
    release,
  };
}

function sessionIdentity(
  fixture: AuthFixture
) {
  return {
    userId: fixture.user.id,
    familyId: fixture.familyId,
  };
}

function tokenIdentity(
  fixture: AuthFixture
) {
  return {
    ...sessionIdentity(fixture),
    tokenId: fixture.token.id,
  };
}

async function claimToken(
  tx: Prisma.TransactionClient,
  fixture: AuthFixture
) {
  return claimRefreshTokenForRotation(
    {
      ...tokenIdentity(fixture),
      currentTime: new Date(),
    },
    tx
  );
}

// Test-only rotation orchestration.

async function attemptRotation(
  tx: Prisma.TransactionClient,
  fixture: AuthFixture
) {
  const claimed = await claimToken(
    tx,
    fixture
  );

  if (!claimed) {
    return null;
  }

  const generated =
    generateRefreshToken(
      fixture.expiresAt
    );

  const replacement =
    await createRefreshToken(
      {
        ...sessionIdentity(fixture),
        tokenHash: generated.tokenHash,
        expiresAt: generated.expiresAt,
      },
      tx
    );

  const linked =
    await linkReplacementToken(
      {
        ...tokenIdentity(fixture),
        replacementTokenId:
          replacement.id,
      },
      tx
    );

  if (!linked) {
    throw new Error(
      "Replacement link failed."
    );
  }

  return replacement;
}

async function countActiveTokens(
  fixture: AuthFixture
) {
  return prisma.refreshToken.count({
    where: {
      ...sessionIdentity(fixture),
      revokedAt: null,
      replacedByTokenId: null,
      expiresAt: {
        gt: new Date(),
      },
    },
  });
}

async function countFamilyTokens(
  fixture: AuthFixture
) {
  return prisma.refreshToken.count({
    where: sessionIdentity(fixture),
  });
}

// Wait for a gate without waiting indefinitely.

async function waitForGate(
  promise: Promise<void>,
  timeoutMs = 4000
): Promise<void> {
  let timer:
    | ReturnType<typeof setTimeout>
    | undefined;

  try {
    await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              "Concurrency gate timed out."
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

// ==========================================
// 2. PostgreSQL Authentication Concurrency
// ==========================================

describe(
  "PostgreSQL Authentication Concurrency Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ======================================
    // 3. Concurrent Token Claim
    // ======================================

    describe("Concurrent Token Claim", () => {
      it("should allow only one of two concurrent token claims", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const results =
              await Promise.all([
                withAuthTransaction(
                  async (tx) =>
                    claimToken(tx, fixture)
                ),

                withAuthTransaction(
                  async (tx) =>
                    claimToken(tx, fixture)
                ),
              ]);

            expect(
              results.filter(Boolean)
            ).toHaveLength(1);

            expect(
              results.filter(
                (result) => !result
              )
            ).toHaveLength(1);

            const stored =
              await findRefreshTokenById(
                tokenIdentity(fixture)
              );

            expect(
              stored?.revocationReason
            ).toBe(
              AUTH_REVOCATION_REASON.ROTATED
            );
          }
        );
      });

      it("should allow only one of five concurrent token claims", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const results =
              await Promise.all(
                Array.from(
                  { length: 5 },
                  () =>
                    withAuthTransaction(
                      async (tx) =>
                        claimToken(
                          tx,
                          fixture
                        )
                    )
                )
              );

            expect(
              results.filter(Boolean)
            ).toHaveLength(1);

            expect(
              results.filter(
                (result) => !result
              )
            ).toHaveLength(4);

            expect(
              await countFamilyTokens(
                fixture
              )
            ).toBe(1);
          }
        );
      });
    });

    // ======================================
    // 4. Concurrent Token Rotation
    // ======================================

    describe("Concurrent Token Rotation", () => {
      it("should create only one replacement for concurrent rotation requests", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const results =
              await Promise.all([
                withUserAuthTransaction(
                  fixture.user.id,
                  async (tx) =>
                    attemptRotation(
                      tx,
                      fixture
                    )
                ),

                withUserAuthTransaction(
                  fixture.user.id,
                  async (tx) =>
                    attemptRotation(
                      tx,
                      fixture
                    )
                ),
              ]);

            const successful =
              results.filter(
                (result) => result !== null
              );

            expect(successful).toHaveLength(
              1
            );

            expect(
              await countFamilyTokens(
                fixture
              )
            ).toBe(2);

            expect(
              await countActiveTokens(
                fixture
              )
            ).toBe(1);

            const original =
              await findRefreshTokenById(
                tokenIdentity(fixture)
              );

            expect(
              original?.replacedByTokenId
            ).toBe(successful[0]?.id);

            const session =
              await findActiveSession({
                ...sessionIdentity(fixture),
                currentTime: new Date(),
              });

            expect(session?.id).toBe(
              successful[0]?.id
            );
          }
        );
      });

      it("should preserve the committed rotation chain under five concurrent requests", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const results =
              await Promise.all(
                Array.from(
                  { length: 5 },
                  () =>
                    withUserAuthTransaction(
                      fixture.user.id,
                      async (tx) =>
                        attemptRotation(
                          tx,
                          fixture
                        )
                    )
                )
              );

            expect(
              results.filter(
                (result) => result !== null
              )
            ).toHaveLength(1);

            expect(
              results.filter(
                (result) => result === null
              )
            ).toHaveLength(4);

            expect(
              await countFamilyTokens(
                fixture
              )
            ).toBe(2);

            expect(
              await countActiveTokens(
                fixture
              )
            ).toBe(1);
          }
        );
      });
    });

    // ======================================
    // 5. User-Level Row Locking
    // ======================================

    describe("User-Level Row Locking", () => {
      it("should reject a competing lock while the same user row is locked", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const acquired = createGate();
            const release = createGate();

            const holder =
              withUserAuthTransaction(
                fixture.user.id,
                async () => {
                  acquired.release();

                  await waitForGate(
                    release.promise
                  );
                }
              );

            // Attach rejection handling immediately.

            const holderResult =
              Promise.allSettled([holder]);

            try {
              await waitForGate(
                acquired.promise
              );

              await expect(
                withAuthTransaction(
                  async (tx) => {
                    return tx.$queryRaw`
                      SELECT "id"
                      FROM "users"
                      WHERE "id" =
                        ${fixture.user.id}::uuid
                      FOR UPDATE NOWAIT
                    `;
                  }
                )
              ).rejects.toMatchObject({
  code: "P2010",
  meta: {
    driverAdapterError: {
      cause: {
        code: "55P03",
        originalCode: "55P03",
        kind: "postgres",
      },
    },
  },
});
            } finally {
              release.release();

              const results =
                await holderResult;

              expect(
                results[0]?.status
              ).toBe("fulfilled");
            }
          }
        );
      });

      it("should allow the same user row to be locked again after commit", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const first =
              await withUserAuthTransaction(
                fixture.user.id,
                async (_tx, user) =>
                  user.id
              );

            const second =
              await withUserAuthTransaction(
                fixture.user.id,
                async (_tx, user) =>
                  user.id
              );

            expect(first).toBe(
              fixture.user.id
            );

            expect(second).toBe(first);
          }
        );
      });

      it("should allow another user to acquire an independent row lock", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await withCommittedAuthFixture(
              async (otherFixture) => {
                const acquired =
                  createGate();

                const release =
                  createGate();

                const holder =
                  withUserAuthTransaction(
                    fixture.user.id,
                    async () => {
                      acquired.release();

                      await waitForGate(
                        release.promise
                      );
                    }
                  );

                const holderResult =
                  Promise.allSettled([
                    holder,
                  ]);

                try {
                  await waitForGate(
                    acquired.promise
                  );

                  const otherUser =
                    await withUserAuthTransaction(
                      otherFixture.user.id,
                      async (_tx, user) =>
                        user
                    );

                  expect(otherUser.id).toBe(
                    otherFixture.user.id
                  );

                  expect(otherUser.id).not.toBe(
                    fixture.user.id
                  );
                } finally {
                  release.release();

                  const results =
                    await holderResult;

                  expect(
                    results[0]?.status
                  ).toBe("fulfilled");
                }
              }
            );
          }
        );
      });
    });

    // ======================================
    // 6. Concurrent Session Revocation
    // ======================================

    describe("Concurrent Session Revocation", () => {
      it("should revoke a token family only once under concurrent logout requests", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const revoke = () =>
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) =>
                  revokeTokenFamily(
                    {
                      ...sessionIdentity(
                        fixture
                      ),
                      revokedAt: new Date(),
                      reason:
                        AUTH_REVOCATION_REASON.LOGOUT,
                    },
                    tx
                  )
              );

            const results =
              await Promise.all([
                revoke(),
                revoke(),
                revoke(),
              ]);

            expect(
              results.reduce(
                (sum, count) =>
                  sum + count,
                0
              )
            ).toBe(1);

            expect(
              results.filter(
                (count) => count === 1
              )
            ).toHaveLength(1);

            expect(
              await countActiveTokens(
                fixture
              )
            ).toBe(0);
          }
        );
      });

      it("should leave no active session when rotation races with logout-all", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            await createAuthTokenFixture(
              prisma,
              fixture.user.id
            );

            await Promise.all([
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) =>
                  attemptRotation(
                    tx,
                    fixture
                  )
              ),

              withUserAuthTransaction(
                fixture.user.id,
                async (tx) =>
                  revokeAllUserSessions(
                    {
                      userId: fixture.user.id,
                      revokedAt: new Date(),
                      reason:
                        AUTH_REVOCATION_REASON.LOGOUT,
                    },
                    tx
                  )
              ),
            ]);

            const unrevoked =
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                  revokedAt: null,
                },
              });

            expect(unrevoked).toBe(0);

            expect(
              await findActiveSession({
                ...sessionIdentity(fixture),
                currentTime: new Date(),
              })
            ).toBeNull();
          }
        );
      });
    });

    // ======================================
    // 7. Concurrent Password Updates
    // ======================================

    describe("Concurrent Password Updates", () => {
      it("should allow only one password update using the same previous password hash", async () => {
        await withCommittedAuthFixture(
          async (fixture) => {
            const firstHash =
              await hashPassword(
                "Concurrent-Password-A@123"
              );

            const secondHash =
              await hashPassword(
                "Concurrent-Password-B@123"
              );

            const update = (
              newPasswordHash: string
            ) =>
              withUserAuthTransaction(
                fixture.user.id,
                async (tx) =>
                  updatePasswordHash(
                    {
                      userId: fixture.user.id,
                      currentPasswordHash:
                        fixture.passwordHash,
                      newPasswordHash,
                    },
                    tx
                  )
              );

            const results =
              await Promise.all([
                update(firstHash),
                update(secondHash),
              ]);

            expect(
              results.filter(Boolean)
            ).toHaveLength(1);

            expect(
              results.filter(
                (result) => !result
              )
            ).toHaveLength(1);

            const storedUser =
              await findUserByEmail(
                fixture.user.email
              );

            const expectedHash =
              results[0]
                ? firstHash
                : secondHash;

            expect(
              storedUser?.passwordHash
            ).toBe(expectedHash);
          }
        );
      });
    });
  }
);