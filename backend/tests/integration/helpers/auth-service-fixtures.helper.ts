import {
  prisma,
} from "./database.helper";

import {
  createAuthUserFixture,
} from "./auth-fixtures.helper";

import type {
  AuthUserFixture,
  CreateAuthUserFixtureOptions,
} from "./auth-fixtures.helper";

// ==========================================
// 1. Committed User-Only Fixture
// ==========================================

/**
 * Creates a committed authentication user
 * without creating any refresh token.
 *
 * Production authentication services can
 * access this user through independent
 * database transactions.
 */
export async function createCommittedAuthUserFixture(
  options: CreateAuthUserFixtureOptions = {}
): Promise<AuthUserFixture> {
  return prisma.$transaction(
    async (transaction) => {
      return createAuthUserFixture(
        transaction,
        options
      );
    },
    {
      maxWait: 5000,
      timeout: 10000,
      isolationLevel: "ReadCommitted",
    }
  );
}

// ==========================================
// 2. Scoped User Fixture Cleanup
// ==========================================

/**
 * Removes only the verified test user
 * and authentication sessions belonging
 * to that user.
 */
export async function cleanupAuthUserFixture(
  fixture: AuthUserFixture
): Promise<void> {
  const userId = fixture.user.id;
  const email = fixture.user.email;

  const expectedEmailPattern =
    /^auth-test-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}@worksphere\.example$/;

  if (!expectedEmailPattern.test(email)) {
    throw new Error(
      "Refusing to clean up a non-test user."
    );
  }

  await prisma.$transaction(
    async (transaction) => {
      const existingUser =
        await transaction.user.findUnique({
          where: {
            id: userId,
          },
          select: {
            id: true,
            email: true,
          },
        });

      // Support repeated cleanup.
      if (!existingUser) {
        return;
      }

      // Verify fixture ownership.
      if (existingUser.email !== email) {
        throw new Error(
          "Authentication fixture identity mismatch."
        );
      }

      // Remove refresh token replacement links.
      await transaction.refreshToken.updateMany({
        where: {
          userId,
          replacedByTokenId: {
            not: null,
          },
        },
        data: {
          replacedByTokenId: null,
        },
      });

      // Delete sessions created during testing.
      await transaction.refreshToken.deleteMany({
        where: {
          userId,
        },
      });

      // Delete only the verified fixture user.
      await transaction.user.delete({
        where: {
          id: userId,
          email,
        },
      });
    },
    {
      maxWait: 5000,
      timeout: 10000,
    }
  );
}

// ==========================================
// 3. User Fixture Lifecycle
// ==========================================

/**
 * Executes a test using a committed user
 * and guarantees a cleanup attempt after
 * successful or failed test execution.
 */
export async function withCommittedAuthUserFixture<T>(
  callback: (
    fixture: AuthUserFixture
  ) => Promise<T>,
  options: CreateAuthUserFixtureOptions = {}
): Promise<T> {
  const fixture =
    await createCommittedAuthUserFixture(
      options
    );

  try {
    return await callback(fixture);
  } finally {
    await cleanupAuthUserFixture(fixture);
  }
}