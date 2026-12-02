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
  createCommittedAuthFixture,
  cleanupAuthFixture,
} from "./helpers/auth-fixtures.helper";

// ==========================================
// Authentication Repository
// ==========================================

import {
  findUserByEmail,
  findUserById,
  findActiveUserById,
  updatePasswordHash,
} from "../../src/modules/auth/repositories/user.repository";

import {
  hashPassword,
  verifyPassword,
} from "../../src/modules/auth/utils/password.util";

import {
  verifyRefreshTokenHash,
} from "../../src/modules/auth/utils/refresh-token.util";

// ==========================================
// PostgreSQL User Repository Integration Tests
// ==========================================

describe("PostgreSQL Authentication User Repository Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ========================================
  // 1. Find User By Email
  // ========================================

  describe("findUserByEmail", () => {
    it("should retrieve an existing user by email", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result = await findUserByEmail(
            fixture.user.email,
            tx
          );

          expect(result?.id).toBe(
            fixture.user.id
          );

          expect(result?.email).toBe(
            fixture.user.email
          );
        }
      );
    });

    it("should return the stored password hash", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result = await findUserByEmail(
            fixture.user.email,
            tx
          );

          expect(result?.passwordHash).toBe(
            fixture.passwordHash
          );

          expect(result).not.toBeNull();

          expect(
            await verifyPassword(
              fixture.password,
              result!.passwordHash
            )
          ).toBe(true);
        }
      );
    });

    it("should return null for an unknown email", async () => {
      await withTestTransaction(async (tx) => {
        const result = await findUserByEmail(
          `unknown-${randomUUID()}@worksphere.example`,
          tx
        );

        expect(result).toBeNull();
      });
    });

    it("should retrieve inactive users for authentication validation", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result = await findUserByEmail(
            fixture.user.email,
            tx
          );

          expect(result?.isActive).toBe(false);
        },
        {
          isActive: false,
        }
      );
    });

    it("should retrieve platform administrator information", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result = await findUserByEmail(
            fixture.user.email,
            tx
          );

          expect(result?.isPlatformAdmin).toBe(
            true
          );
        },
        {
          isPlatformAdmin: true,
        }
      );
    });

    it("should retrieve unverified email information", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result = await findUserByEmail(
            fixture.user.email,
            tx
          );

          expect(result?.emailVerifiedAt).toBeNull();
        },
        {
          emailVerified: false,
        }
      );
    });

    it("should perform an exact email lookup", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result = await findUserByEmail(
            fixture.user.email.toUpperCase(),
            tx
          );

          expect(result).toBeNull();
        }
      );
    });
  });

  // ========================================
  // 2. Find User By ID
  // ========================================

  describe("findUserById", () => {
    it("should retrieve an existing user by ID", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result = await findUserById(
            fixture.user.id,
            tx
          );

          expect(result).toEqual({
            id: fixture.user.id,
            name: fixture.user.name,
            email: fixture.user.email,
            isPlatformAdmin:
              fixture.user.isPlatformAdmin,
            isActive: fixture.user.isActive,
            emailVerifiedAt:
              fixture.user.emailVerifiedAt,
          });
        }
      );
    });

    it("should exclude password hashes from user lookup", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result = await findUserById(
            fixture.user.id,
            tx
          );

          expect(result).not.toBeNull();

          expect(result).not.toHaveProperty(
            "passwordHash"
          );
        }
      );
    });

    it("should return null for an unknown user ID", async () => {
      await withTestTransaction(async (tx) => {
        const result = await findUserById(
          randomUUID(),
          tx
        );

        expect(result).toBeNull();
      });
    });

    it("should retrieve inactive users", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result = await findUserById(
            fixture.user.id,
            tx
          );

          expect(result?.isActive).toBe(false);
        },
        {
          isActive: false,
        }
      );
    });
  });

  // ========================================
  // 3. Find Active User By ID
  // ========================================

  describe("findActiveUserById", () => {
    it("should retrieve an active user", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result =
            await findActiveUserById(
              fixture.user.id,
              tx
            );

          expect(result?.id).toBe(
            fixture.user.id
          );

          expect(result?.isActive).toBe(true);
        }
      );
    });

    it("should exclude inactive users", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result =
            await findActiveUserById(
              fixture.user.id,
              tx
            );

          expect(result).toBeNull();
        },
        {
          isActive: false,
        }
      );
    });

    it("should return null for an unknown user", async () => {
      await withTestTransaction(async (tx) => {
        const result =
          await findActiveUserById(
            randomUUID(),
            tx
          );

        expect(result).toBeNull();
      });
    });

    it("should exclude password hashes from active user lookup", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const result =
            await findActiveUserById(
              fixture.user.id,
              tx
            );

          expect(result).not.toBeNull();

          expect(result).not.toHaveProperty(
            "passwordHash"
          );
        }
      );
    });
  });

  // ========================================
  // 4. Update Password Hash
  // ========================================

  describe("updatePasswordHash", () => {
    const NEW_PASSWORD =
      "WorkSphere-New-Test-Password@456";

    it("should update the password hash for an active user", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const newPasswordHash =
            await hashPassword(NEW_PASSWORD);

          const result =
            await updatePasswordHash(
              {
                userId: fixture.user.id,
                currentPasswordHash:
                  fixture.passwordHash,
                newPasswordHash,
              },
              tx
            );

          expect(result).toBe(true);

          const updatedUser =
            await findUserByEmail(
              fixture.user.email,
              tx
            );

          expect(updatedUser?.passwordHash).toBe(
            newPasswordHash
          );
        }
      );
    });

    it("should allow verification using the updated password", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const newPasswordHash =
            await hashPassword(NEW_PASSWORD);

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

          const updatedUser =
            await findUserByEmail(
              fixture.user.email,
              tx
            );

          expect(updatedUser).not.toBeNull();

          expect(
            await verifyPassword(
              NEW_PASSWORD,
              updatedUser!.passwordHash
            )
          ).toBe(true);

          expect(
            await verifyPassword(
              fixture.password,
              updatedUser!.passwordHash
            )
          ).toBe(false);
        }
      );
    });

    it("should reject an incorrect current password hash", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const incorrectHash =
            await hashPassword(
              "Incorrect-Test-Password@123"
            );

          const newPasswordHash =
            await hashPassword(NEW_PASSWORD);

          const result =
            await updatePasswordHash(
              {
                userId: fixture.user.id,
                currentPasswordHash:
                  incorrectHash,
                newPasswordHash,
              },
              tx
            );

          expect(result).toBe(false);

          const unchangedUser =
            await findUserByEmail(
              fixture.user.email,
              tx
            );

          expect(
            unchangedUser?.passwordHash
          ).toBe(fixture.passwordHash);
        }
      );
    });

    it("should reject password updates for inactive users", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const newPasswordHash =
            await hashPassword(NEW_PASSWORD);

          const result =
            await updatePasswordHash(
              {
                userId: fixture.user.id,
                currentPasswordHash:
                  fixture.passwordHash,
                newPasswordHash,
              },
              tx
            );

          expect(result).toBe(false);

          const unchangedUser =
            await findUserByEmail(
              fixture.user.email,
              tx
            );

          expect(
            unchangedUser?.passwordHash
          ).toBe(fixture.passwordHash);
        },
        {
          isActive: false,
        }
      );
    });

    it("should return false for a nonexistent user", async () => {
      await withTestTransaction(async (tx) => {
        const currentPasswordHash =
          await hashPassword(
            "Existing-Test-Password@123"
          );

        const newPasswordHash =
          await hashPassword(NEW_PASSWORD);

        const result =
          await updatePasswordHash(
            {
              userId: randomUUID(),
              currentPasswordHash,
              newPasswordHash,
            },
            tx
          );

        expect(result).toBe(false);
      });
    });

    it("should prevent updates using a stale password hash", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const firstHash =
            await hashPassword(NEW_PASSWORD);

          const secondHash =
            await hashPassword(
              "Another-Test-Password@789"
            );

          const firstResult =
            await updatePasswordHash(
              {
                userId: fixture.user.id,
                currentPasswordHash:
                  fixture.passwordHash,
                newPasswordHash: firstHash,
              },
              tx
            );

          const secondResult =
            await updatePasswordHash(
              {
                userId: fixture.user.id,
                currentPasswordHash:
                  fixture.passwordHash,
                newPasswordHash: secondHash,
              },
              tx
            );

          expect(firstResult).toBe(true);
          expect(secondResult).toBe(false);

          const updatedUser =
            await findUserByEmail(
              fixture.user.email,
              tx
            );

          expect(updatedUser?.passwordHash).toBe(
            firstHash
          );
        }
      );
    });

    it("should not modify another user's password hash", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const otherFixture =
            await createAuthUserFixture(tx);

          const newPasswordHash =
            await hashPassword(NEW_PASSWORD);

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

          const otherUser =
            await findUserByEmail(
              otherFixture.user.email,
              tx
            );

          expect(otherUser?.passwordHash).toBe(
            otherFixture.passwordHash
          );
        }
      );
    });

    it("should preserve unrelated user fields", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const before = await findUserById(
            fixture.user.id,
            tx
          );

          expect(before).not.toBeNull();

          const newPasswordHash =
            await hashPassword(NEW_PASSWORD);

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

          const after = await findUserById(
            fixture.user.id,
            tx
          );

          expect(after).toEqual(before);
        }
      );
    });
  });

  // ========================================
  // 5. Fixture Lifecycle and Isolation
  // ========================================

  describe("Authentication Fixture Lifecycle", () => {
    it("should generate unique authentication users", async () => {
      await withTestTransaction(async (tx) => {
        const first =
          await createAuthUserFixture(tx);

        const second =
          await createAuthUserFixture(tx);

        expect(first.user.id).not.toBe(
          second.user.id
        );

        expect(first.user.email).not.toBe(
          second.user.email
        );

        expect(first.passwordHash).not.toBe(
          second.passwordHash
        );
      });
    });

    it("should persist only the refresh token hash", async () => {
      await withAuthTestFixture(
        async (tx, fixture) => {
          const storedToken =
            await tx.refreshToken.findUnique({
              where: {
                id: fixture.token.id,
              },
            });

          expect(storedToken).not.toBeNull();

          expect(storedToken?.tokenHash).toBe(
            fixture.tokenHash
          );

          expect(storedToken?.tokenHash).not.toBe(
            fixture.refreshToken
          );

          expect(
            verifyRefreshTokenHash(
              fixture.refreshToken,
              storedToken!.tokenHash
            )
          ).toBe(true);

          expect(storedToken).not.toHaveProperty(
            "refreshToken"
          );
        }
      );
    });

    it("should roll back authentication fixture records", async () => {
      let userId = "";
      let tokenId = "";

      await withAuthTestFixture(
        async (tx, fixture) => {
          userId = fixture.user.id;
          tokenId = fixture.token.id;

          expect(
            await findUserById(userId, tx)
          ).not.toBeNull();
        }
      );

      expect(userId).not.toBe("");
      expect(tokenId).not.toBe("");

      expect(
        await findUserById(userId)
      ).toBeNull();

      expect(
        await prisma.refreshToken.findUnique({
          where: {
            id: tokenId,
          },
        })
      ).toBeNull();
    });

    it("should make committed fixtures visible and clean them up", async () => {
      const identity =
        await withCommittedAuthFixture(
          async (fixture) => {
            const user = await findUserByEmail(
              fixture.user.email
            );

            expect(user?.id).toBe(
              fixture.user.id
            );

            const additionalToken =
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

            return {
              userId: fixture.user.id,
              tokenId: fixture.token.id,
              additionalTokenId:
                additionalToken.token.id,
            };
          }
        );

      expect(
        await findUserById(identity.userId)
      ).toBeNull();

      expect(
        await prisma.refreshToken.count({
          where: {
            id: {
              in: [
                identity.tokenId,
                identity.additionalTokenId,
              ],
            },
          },
        })
      ).toBe(0);
    });

    it("should support repeated scoped fixture cleanup", async () => {
      const fixture =
        await createCommittedAuthFixture();

      try {
        expect(
          await findUserById(fixture.user.id)
        ).not.toBeNull();

        await cleanupAuthFixture(fixture);

        await cleanupAuthFixture(fixture);

        expect(
          await findUserById(fixture.user.id)
        ).toBeNull();

        expect(
          await prisma.refreshToken.count({
            where: {
              userId: fixture.user.id,
            },
          })
        ).toBe(0);
      } finally {
        await cleanupAuthFixture(fixture);
      }
    });
  });
});