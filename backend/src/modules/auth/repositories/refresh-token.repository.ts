import { prisma } from "../../../config/database";
import { AppError } from "../../../errors/AppError";

import {
  AUTH_REFRESH_TOKEN_SELECT,
  AUTH_SESSION_SELECT,
  AUTH_REVOCATION_REASON,
} from "../types/auth-repository.types";

import type {
  AuthRepositoryClient,
  AuthRefreshToken,
  AuthSession,
  CreateRefreshTokenInput,
  RefreshTokenIdentity,
  ClaimRefreshTokenInput,
  LinkReplacementTokenInput,
  FindActiveSessionInput,
  RevokeRefreshTokenInput,
  RevokeTokenFamilyInput,
  RevokeUserSessionsInput,
  AuthRevocationReason,
} from "../types/auth-repository.types";

import { isValidRefreshTokenHash } from "../utils/refresh-token.util";

// ==========================================
// Internal Date Validation
// ==========================================

function isValidDate(value: unknown): value is Date {
  return (
    value instanceof Date &&
    Number.isFinite(value.getTime())
  );
}

// ==========================================
// Revocation Input Validation
// ==========================================

function validateRevocationInput(
  revokedAt: Date,
  reason: AuthRevocationReason
): void {
  if (!isValidDate(revokedAt)) {
    throw new AppError(
      "Invalid refresh token revocation time",
      500,
      "INVALID_REFRESH_TOKEN_REVOCATION_TIME"
    );
  }

  if (
    !Object.values(AUTH_REVOCATION_REASON).includes(reason) ||
    reason === AUTH_REVOCATION_REASON.ROTATED
  ) {
    throw new AppError(
      "Invalid refresh token revocation reason",
      500,
      "INVALID_REFRESH_TOKEN_REVOCATION_REASON"
    );
  }
}

// ==========================================
// 1. Create Refresh Token
// ==========================================

// Stores the refresh token hash.
// Raw refresh tokens must never be persisted.

export async function createRefreshToken(
  input: CreateRefreshTokenInput,
  client: AuthRepositoryClient = prisma
): Promise<AuthRefreshToken> {
  if (!isValidRefreshTokenHash(input.tokenHash)) {
    throw new AppError(
      "Invalid refresh token hash",
      500,
      "INVALID_REFRESH_TOKEN_HASH"
    );
  }

  if (
    !isValidDate(input.expiresAt) ||
    input.expiresAt.getTime() <= Date.now()
  ) {
    throw new AppError(
      "Invalid refresh token expiration",
      500,
      "INVALID_REFRESH_TOKEN_EXPIRATION"
    );
  }

  return client.refreshToken.create({
    data: {
      userId: input.userId,
      familyId: input.familyId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
    },
    select: AUTH_REFRESH_TOKEN_SELECT,
  });
}

// ==========================================
// 2. Find Refresh Token by Hash
// ==========================================

// Includes revoked and expired tokens
// for historical lookup and reuse detection.

export async function findRefreshTokenByHash(
  tokenHash: string,
  client: AuthRepositoryClient = prisma
): Promise<AuthRefreshToken | null> {
  if (!isValidRefreshTokenHash(tokenHash)) {
    return null;
  }

  return client.refreshToken.findUnique({
    where: {
      tokenHash,
    },
    select: AUTH_REFRESH_TOKEN_SELECT,
  });
}

// ==========================================
// 3. Find Refresh Token by Scoped Identity
// ==========================================

export async function findRefreshTokenById(
  input: RefreshTokenIdentity,
  client: AuthRepositoryClient = prisma
): Promise<AuthRefreshToken | null> {
  return client.refreshToken.findUnique({
    where: {
      userId_familyId_id: {
        userId: input.userId,
        familyId: input.familyId,
        id: input.tokenId,
      },
    },
    select: AUTH_REFRESH_TOKEN_SELECT,
  });
}

// ==========================================
// 4. Claim Refresh Token for Rotation
// ==========================================

// Must execute inside the rotation transaction.

export async function claimRefreshTokenForRotation(
  input: ClaimRefreshTokenInput,
  client: AuthRepositoryClient
): Promise<boolean> {
  if (!isValidDate(input.currentTime)) {
    throw new AppError(
      "Invalid refresh token rotation time",
      500,
      "INVALID_REFRESH_TOKEN_ROTATION_TIME"
    );
  }

  const result = await client.refreshToken.updateMany({
    where: {
      id: input.tokenId,
      userId: input.userId,
      familyId: input.familyId,
      revokedAt: null,
      replacedByTokenId: null,
      expiresAt: {
        gt: input.currentTime,
      },
    },
    data: {
      revokedAt: input.currentTime,
      lastUsedAt: input.currentTime,
      revocationReason: AUTH_REVOCATION_REASON.ROTATED,
    },
  });

  return result.count === 1;
}

// ==========================================
// 5. Link Replacement Token
// ==========================================

// Must execute inside the rotation transaction.

export async function linkReplacementToken(
  input: LinkReplacementTokenInput,
  client: AuthRepositoryClient
): Promise<boolean> {
  if (input.tokenId === input.replacementTokenId) {
    throw new AppError(
      "A refresh token cannot replace itself",
      500,
      "INVALID_REFRESH_TOKEN_REPLACEMENT"
    );
  }

  const result = await client.refreshToken.updateMany({
    where: {
      id: input.tokenId,
      userId: input.userId,
      familyId: input.familyId,
      revokedAt: {
        not: null,
      },
      revocationReason: AUTH_REVOCATION_REASON.ROTATED,
      replacedByTokenId: null,
    },
    data: {
      replacedByTokenId: input.replacementTokenId,
    },
  });

  return result.count === 1;
}

// ==========================================
// 6. Find Active Session
// ==========================================

// Uses the stable refresh token family ID.
// Password and refresh token hashes are excluded.

export async function findActiveSession(
  input: FindActiveSessionInput,
  client: AuthRepositoryClient = prisma
): Promise<AuthSession | null> {
  if (!isValidDate(input.currentTime)) {
    throw new AppError(
      "Invalid session lookup time",
      500,
      "INVALID_SESSION_LOOKUP_TIME"
    );
  }

  return client.refreshToken.findFirst({
    where: {
      userId: input.userId,
      familyId: input.familyId,
      revokedAt: null,
      replacedByTokenId: null,
      expiresAt: {
        gt: input.currentTime,
      },
      user: {
        isActive: true,
      },
    },
    orderBy: [
      {
        createdAt: "desc",
      },
      {
        id: "desc",
      },
    ],
    select: AUTH_SESSION_SELECT,
  });
}

// ==========================================
// 7. Revoke Individual Refresh Token
// ==========================================

// Preserves existing revocation history.

export async function revokeRefreshToken(
  input: RevokeRefreshTokenInput,
  client: AuthRepositoryClient = prisma
): Promise<boolean> {
  validateRevocationInput(
    input.revokedAt,
    input.reason
  );

  const result = await client.refreshToken.updateMany({
    where: {
      id: input.tokenId,
      userId: input.userId,
      familyId: input.familyId,
      revokedAt: null,
    },
    data: {
      revokedAt: input.revokedAt,
      revocationReason: input.reason,
    },
  });

  return result.count === 1;
}

// ==========================================
// 8. Revoke Refresh Token Family
// ==========================================

// Used for session logout and token reuse detection.
// Previously revoked token history is preserved.

export async function revokeTokenFamily(
  input: RevokeTokenFamilyInput,
  client: AuthRepositoryClient = prisma
): Promise<number> {
  validateRevocationInput(
    input.revokedAt,
    input.reason
  );

  const result = await client.refreshToken.updateMany({
    where: {
      userId: input.userId,
      familyId: input.familyId,
      revokedAt: null,
    },
    data: {
      revokedAt: input.revokedAt,
      revocationReason: input.reason,
    },
  });

  return result.count;
}

// ==========================================
// 9. Revoke All User Sessions
// ==========================================

// Revokes all previously unrevoked tokens
// belonging to the specified user.

export async function revokeAllUserSessions(
  input: RevokeUserSessionsInput,
  client: AuthRepositoryClient = prisma
): Promise<number> {
  validateRevocationInput(
    input.revokedAt,
    input.reason
  );

  const result = await client.refreshToken.updateMany({
    where: {
      userId: input.userId,
      revokedAt: null,
    },
    data: {
      revokedAt: input.revokedAt,
      revocationReason: input.reason,
    },
  });

  return result.count;
}