import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";

import type {
  Prisma,
} from "../../../generated/prisma/client";

// ==========================================
// Authentication Transaction Configuration
// ==========================================

export const AUTH_TRANSACTION_CONFIG = Object.freeze({
  maxWait: 5000,
  timeout: 10000,
  isolationLevel: "ReadCommitted" as const,
});

// ==========================================
// Authentication Transaction Types
// ==========================================

export type AuthTransactionClient =
  Prisma.TransactionClient;

export type AuthTransactionCallback<T> = (
  transaction: AuthTransactionClient
) => Promise<T>;

export type LockedAuthUser = {
  readonly id: string;
  readonly isActive: boolean;
};

// ==========================================
// Execute Authentication Transaction
// ==========================================

// Automatically commits successful operations
// and rolls back when the callback throws.

export async function withAuthTransaction<T>(
  callback: AuthTransactionCallback<T>
): Promise<T> {
  return prisma.$transaction(
    async (transaction) => {
      return callback(transaction);
    },
    {
      maxWait: AUTH_TRANSACTION_CONFIG.maxWait,
      timeout: AUTH_TRANSACTION_CONFIG.timeout,
      isolationLevel:
        AUTH_TRANSACTION_CONFIG.isolationLevel,
    }
  );
}

// ==========================================
// Acquire Authentication User Lock
// ==========================================

// Locks the specified user row until the
// surrounding transaction commits or rolls back.
//
// Authentication write operations must acquire
// this lock before reading or modifying sessions.

export async function lockAuthUser(
  userId: string,
  transaction: AuthTransactionClient
): Promise<LockedAuthUser | null> {
  const users = await transaction.$queryRaw<
    LockedAuthUser[]
  >`
    SELECT
      "id",
      "isActive"
    FROM "users"
    WHERE "id" = ${userId}::uuid
    FOR UPDATE
  `;

  return users[0] ?? null;
}

// ==========================================
// Execute User-Scoped Authentication Transaction
// ==========================================

// Acquires the user lock before executing
// authentication-related business operations.

export async function withUserAuthTransaction<T>(
  userId: string,
  callback: (
    transaction: AuthTransactionClient,
    user: LockedAuthUser
  ) => Promise<T>
): Promise<T> {
  return withAuthTransaction(async (transaction) => {
    const user = await lockAuthUser(
      userId,
      transaction
    );

    if (!user) {
      throw new AppError(
        "Invalid authentication credentials",
        401,
        "INVALID_AUTHENTICATION_CREDENTIALS"
      );
    }

    return callback(transaction, user);
  });
}