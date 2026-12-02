import { randomUUID } from "node:crypto";

import type {
  Prisma,
} from "../../../src/generated/prisma/client";

import {
  prisma,
} from "./database.helper";

import {
  withTestTransaction,
} from "./fixtures.helper";

import {
  hashPassword,
} from "../../../src/modules/auth/utils/password.util";

import {
  generateRefreshToken,
} from "../../../src/modules/auth/utils/refresh-token.util";

// ==========================================
// 1. Authentication Fixture Constants
// ==========================================

export const AUTH_FIXTURE_CONFIG = Object.freeze({
  emailPrefix: "auth-test-",
  emailDomain: "worksphere.example",
  defaultPassword: "WorkSphere-Test-Password@123",
});

// ==========================================
// 2. Authentication Fixture Types
// ==========================================

export interface CreateAuthUserFixtureOptions {
  readonly isActive?: boolean;
  readonly isPlatformAdmin?: boolean;
  readonly emailVerified?: boolean;
  readonly password?: string;
}

export interface CreateAuthTokenFixtureOptions {
  readonly familyId?: string;
  readonly expiresAt?: Date;
}

export type AuthFixtureClient = Pick<
  Prisma.TransactionClient,
  "user" | "refreshToken"
>;

// ==========================================
// 3. Create Authentication User Fixture
// ==========================================

export async function createAuthUserFixture(
  client: AuthFixtureClient,
  options: CreateAuthUserFixtureOptions = {}
) {
  const suffix = randomUUID();

  const password =
    options.password ??
    AUTH_FIXTURE_CONFIG.defaultPassword;

  const passwordHash = await hashPassword(
    password
  );

  const email =
    `${AUTH_FIXTURE_CONFIG.emailPrefix}` +
    `${suffix}@${AUTH_FIXTURE_CONFIG.emailDomain}`;

  const user = await client.user.create({
    data: {
      name: "Authentication Integration Test User",
      email,
      passwordHash,
      isActive: options.isActive ?? true,
      isPlatformAdmin:
        options.isPlatformAdmin ?? false,
      emailVerifiedAt:
        options.emailVerified === false
          ? null
          : new Date(),
    },
  });

  return {
    user,
    password,
    passwordHash,
  };
}

export type AuthUserFixture = Awaited<
  ReturnType<typeof createAuthUserFixture>
>;

// ==========================================
// 4. Create Authentication Token Fixture
// ==========================================

export async function createAuthTokenFixture(
  client: AuthFixtureClient,
  userId: string,
  options: CreateAuthTokenFixtureOptions = {}
) {
  const familyId =
    options.familyId ?? randomUUID();

  const generatedToken =
    generateRefreshToken();

  const expiresAt =
    options.expiresAt ??
    generatedToken.expiresAt;

  const token =
    await client.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: generatedToken.tokenHash,
        expiresAt,
      },
    });

  return {
    token,
    familyId,
    refreshToken: generatedToken.refreshToken,
    tokenHash: generatedToken.tokenHash,
    expiresAt,
  };
}

export type AuthTokenFixture = Awaited<
  ReturnType<typeof createAuthTokenFixture>
>;

// ==========================================
// 5. Create Combined Authentication Fixture
// ==========================================

export async function createAuthFixture(
  client: AuthFixtureClient,
  options: CreateAuthUserFixtureOptions = {}
) {
  const userFixture =
    await createAuthUserFixture(
      client,
      options
    );

  const tokenFixture =
    await createAuthTokenFixture(
      client,
      userFixture.user.id
    );

  return {
    ...userFixture,
    ...tokenFixture,
  };
}

export type AuthFixture = Awaited<
  ReturnType<typeof createAuthFixture>
>;

// ==========================================
// 6. Rollback-Based Authentication Fixture
// ==========================================

// Reuses the existing transaction-based
// integration test isolation helper.
//
// All changes are rolled back after the test.

export async function withAuthTestFixture(
  callback: (
    transaction: Prisma.TransactionClient,
    fixture: AuthFixture
  ) => Promise<void>,
  options: CreateAuthUserFixtureOptions = {}
): Promise<void> {
  await withTestTransaction(
    async (transaction) => {
      const fixture =
        await createAuthFixture(
          transaction,
          options
        );

      await callback(
        transaction,
        fixture
      );
    }
  );
}

// ==========================================
// 7. Create Committed Authentication Fixture
// ==========================================

// Required for tests involving multiple
// independent PostgreSQL transactions.

export async function createCommittedAuthFixture(
  options: CreateAuthUserFixtureOptions = {}
): Promise<AuthFixture> {
  return prisma.$transaction(
    async (transaction) => {
      return createAuthFixture(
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
// 8. Scoped Authentication Fixture Cleanup
// ==========================================

export async function cleanupAuthFixture(
  fixture: AuthFixture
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

      // Allow repeated cleanup safely.
      if (!existingUser) {
        return;
      }

      if (existingUser.email !== email) {
        throw new Error(
          "Authentication fixture identity mismatch."
        );
      }

      // Remove self-referencing replacement
      // links before deleting token records.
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

      // Delete only this fixture user's tokens.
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
// 9. Committed Fixture Lifecycle
// ==========================================

export async function withCommittedAuthFixture<T>(
  callback: (
    fixture: AuthFixture
  ) => Promise<T>,
  options: CreateAuthUserFixtureOptions = {}
): Promise<T> {
  const fixture =
    await createCommittedAuthFixture(
      options
    );

  try {
    return await callback(fixture);
  } finally {
    await cleanupAuthFixture(fixture);
  }
}