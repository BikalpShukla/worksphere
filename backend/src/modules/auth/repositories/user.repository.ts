import { prisma } from "../../../config/database";

import {
  AUTH_USER_SELECT,
  AUTH_USER_CREDENTIALS_SELECT,
} from "../types/auth-repository.types";

import type {
  AuthRepositoryClient,
  AuthUser,
  AuthUserCredentials,
  UpdatePasswordHashInput,
} from "../types/auth-repository.types";

// ==========================================
// Find User by Email
// ==========================================

// Used during login.
// Password hash is selected explicitly
// for credential verification.

export async function findUserByEmail(
  email: string,
  client: AuthRepositoryClient = prisma
): Promise<AuthUserCredentials | null> {
  return client.user.findUnique({
    where: {
      email,
    },

    select: AUTH_USER_CREDENTIALS_SELECT,
  });
}

// ==========================================
// Find User by ID
// ==========================================

// Returns user information without
// exposing the password hash.

export async function findUserById(
  userId: string,
  client: AuthRepositoryClient = prisma
): Promise<AuthUser | null> {
  return client.user.findUnique({
    where: {
      id: userId,
    },

    select: AUTH_USER_SELECT,
  });
}

// ==========================================
// Find Active User by ID
// ==========================================

// Used during authenticated requests
// to reject disabled user accounts.

export async function findActiveUserById(
  userId: string,
  client: AuthRepositoryClient = prisma
): Promise<AuthUser | null> {
  return client.user.findUnique({
    where: {
      id: userId,

      isActive: true,
    },

    select: AUTH_USER_SELECT,
  });
}

// ==========================================
// Conditional Password Hash Update
// ==========================================

// Prevents overwriting a password hash
// that was concurrently changed.
//
// Returns true only when the expected
// password hash was successfully replaced.

export async function updatePasswordHash(
  input: UpdatePasswordHashInput,
  client: AuthRepositoryClient = prisma
): Promise<boolean> {
  const result = await client.user.updateMany({
    where: {
      id: input.userId,

      passwordHash: input.currentPasswordHash,

      isActive: true,
    },

    data: {
      passwordHash: input.newPasswordHash,
    },
  });

  return result.count === 1;
}