import { AppError } from "../../../errors/AppError";

import {
  findActiveUserById,
} from "../repositories/user.repository";

import {
  findRefreshTokenByHash,
  claimRefreshTokenForRotation,
  createRefreshToken,
  linkReplacementToken,
  revokeTokenFamily,
} from "../repositories/refresh-token.repository";

import {
  withUserAuthTransaction,
} from "../utils/auth-transaction.util";

import {
  generateAccessToken,
} from "../utils/jwt.util";

import {
  hashRefreshToken,
  generateRefreshToken,
  isRefreshTokenExpired,
} from "../utils/refresh-token.util";

import {
  validateRefreshSessionInput,
} from "../validations/auth.validation";

import {
  AUTH_REVOCATION_REASON,
} from "../types/auth-repository.types";

import {
  AUTH_REFRESH_FAILURE_REASON,
} from "../types/auth-service.types";

import type {
  AuthSessionResult,
  AuthRefreshFailureReason,
  RefreshTransactionFailure,
  RefreshTransactionResult,
} from "../types/auth-service.types";

/**
 * Constructs a rejected refresh transaction result.
 *
 * Security-related database changes must commit
 * before the corresponding authentication error
 * is thrown outside the transaction.
 */
function refreshFailure(
  reason: AuthRefreshFailureReason
): RefreshTransactionFailure {
  return {
    success: false,
    reason,
  };
}

/**
 * Converts internal refresh rejection reasons
 * into safe authentication errors.
 */
function createRefreshError(
  reason: AuthRefreshFailureReason
): AppError {
  if (
    reason ===
    AUTH_REFRESH_FAILURE_REASON.EXPIRED_TOKEN
  ) {
    return new AppError(
      "Refresh token has expired",
      401,
      "REFRESH_TOKEN_EXPIRED"
    );
  }

  return new AppError(
    "Invalid refresh token",
    401,
    "INVALID_REFRESH_TOKEN"
  );
}

/**
 * Rotates a valid refresh token and issues
 * a new access token.
 *
 * All session mutations are serialized using
 * the authenticated user's database row lock.
 */
export async function refresh(
  input: unknown
): Promise<AuthSessionResult> {
  const validatedInput =
    validateRefreshSessionInput(input);

  const tokenHash = hashRefreshToken(
    validatedInput.refreshToken
  );

  /**
   * Initial lookup identifies the token owner.
   *
   * This result must not be trusted for
   * authorization or rotation decisions.
   */
  const initialToken =
    await findRefreshTokenByHash(tokenHash);

  if (!initialToken) {
    throw createRefreshError(
      AUTH_REFRESH_FAILURE_REASON.INVALID_TOKEN
    );
  }

  const result =
    await withUserAuthTransaction<RefreshTransactionResult>(
      initialToken.userId,

      async (transaction, lockedUser) => {
        /**
         * Retrieve fresh token state after
         * acquiring the user-level lock.
         */
        const currentToken =
          await findRefreshTokenByHash(
            tokenHash,
            transaction
          );

        if (
          !currentToken ||
          currentToken.id !== initialToken.id ||
          currentToken.userId !== lockedUser.id ||
          currentToken.familyId !==
            initialToken.familyId
        ) {
          return refreshFailure(
            AUTH_REFRESH_FAILURE_REASON.INVALID_TOKEN
          );
        }

        /**
         * Capture the current time after
         * acquiring the database lock.
         */
        const currentTime = new Date();

        /**
         * Reject expired refresh sessions.
         */
        if (
          isRefreshTokenExpired(
            currentToken.expiresAt,
            currentTime
          )
        ) {
          return refreshFailure(
            AUTH_REFRESH_FAILURE_REASON.EXPIRED_TOKEN
          );
        }

        /**
         * Detect reuse of an already rotated token.
         *
         * Revoke the entire session family.
         * Return a failure instead of throwing
         * so the revocation transaction commits.
         */
        if (currentToken.revokedAt !== null) {
          if (
            currentToken.revocationReason ===
            AUTH_REVOCATION_REASON.ROTATED
          ) {
            await revokeTokenFamily(
              {
                userId: currentToken.userId,
                familyId: currentToken.familyId,
                revokedAt: currentTime,
                reason:
                  AUTH_REVOCATION_REASON.TOKEN_REUSE,
              },
              transaction
            );

            return refreshFailure(
              AUTH_REFRESH_FAILURE_REASON.TOKEN_REUSE
            );
          }

          return refreshFailure(
            AUTH_REFRESH_FAILURE_REASON.REVOKED_TOKEN
          );
        }

        /**
         * Reject inconsistent token state.
         */
        if (
          currentToken.replacedByTokenId !== null
        ) {
          return refreshFailure(
            AUTH_REFRESH_FAILURE_REASON.INVALID_TOKEN
          );
        }

        /**
         * Reject inactive accounts.
         */
        if (!lockedUser.isActive) {
          return refreshFailure(
            AUTH_REFRESH_FAILURE_REASON.INACTIVE_USER
          );
        }

        const user = await findActiveUserById(
          currentToken.userId,
          transaction
        );

        if (!user) {
          return refreshFailure(
            AUTH_REFRESH_FAILURE_REASON.INACTIVE_USER
          );
        }

        /**
         * Atomically claim the current token
         * for rotation.
         */
        const claimed =
          await claimRefreshTokenForRotation(
            {
              userId: currentToken.userId,
              familyId: currentToken.familyId,
              tokenId: currentToken.id,
              currentTime,
            },
            transaction
          );

        if (!claimed) {
          return refreshFailure(
            AUTH_REFRESH_FAILURE_REASON.INVALID_TOKEN
          );
        }

        /**
         * Generate a replacement token without
         * extending the original session deadline.
         */
        const replacementToken =
          generateRefreshToken(
            currentToken.expiresAt
          );

        /**
         * Persist only the replacement token hash.
         */
        const storedReplacement =
          await createRefreshToken(
            {
              userId: currentToken.userId,
              familyId: currentToken.familyId,
              tokenHash:
                replacementToken.tokenHash,
              expiresAt:
                replacementToken.expiresAt,
            },
            transaction
          );

        /**
         * Link the old token to its replacement.
         */
        const linked =
          await linkReplacementToken(
            {
              userId: currentToken.userId,
              familyId: currentToken.familyId,
              tokenId: currentToken.id,
              replacementTokenId:
                storedReplacement.id,
            },
            transaction
          );

        /**
         * Roll back all changes if the
         * replacement relationship cannot
         * be established.
         */
        if (!linked) {
          throw new AppError(
            "Refresh token rotation failed",
            500,
            "REFRESH_TOKEN_ROTATION_FAILED"
          );
        }

        /**
         * Issue a new access token using the
         * existing session family identifier.
         */
        const accessToken =
          generateAccessToken({
            userId: user.id,
            sessionId: currentToken.familyId,
          });

        return {
          success: true,

          session: {
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
              isPlatformAdmin:
                user.isPlatformAdmin,
              isActive: user.isActive,
              emailVerifiedAt:
                user.emailVerifiedAt,
            },

            sessionId: currentToken.familyId,

            tokens: {
              accessToken:
                accessToken.accessToken,

              tokenType:
                accessToken.tokenType,

              expiresIn:
                accessToken.expiresIn,

              refreshToken:
                replacementToken.refreshToken,

              refreshTokenExpiresAt:
                storedReplacement.expiresAt,
            },
          },
        };
      }
    );

  /**
   * Throw authentication errors only after
   * the transaction has completed.
   *
   * This ensures token reuse revocation
   * is not accidentally rolled back.
   */
  if (!result.success) {
    throw createRefreshError(result.reason);
  }

  return result.session;
}