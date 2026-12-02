import {
  revokeTokenFamily,
  revokeAllUserSessions,
} from "../repositories/refresh-token.repository";

import {
  withUserAuthTransaction,
} from "../utils/auth-transaction.util";

import {
  validateLogoutInput,
  validateLogoutAllInput,
} from "../validations/auth.validation";

import {
  AUTH_REVOCATION_REASON,
} from "../types/auth-repository.types";

import type {
  LogoutResult,
} from "../types/auth-service.types";

/**
 * Revokes the current authenticated session.
 *
 * The session identifier represents the refresh
 * token family ID, not an individual token ID.
 *
 * User identity must come from trusted
 * authentication middleware.
 */
export async function logout(
  input: unknown
): Promise<LogoutResult> {
  const validatedInput =
    validateLogoutInput(input);

  return withUserAuthTransaction(
    validatedInput.userId,

    async (transaction) => {
      const revokedAt = new Date();

      /**
       * Revoke every unrevoked token belonging
       * to this specific user and session family.
       */
      const revokedTokens =
        await revokeTokenFamily(
          {
            userId: validatedInput.userId,

            familyId:
              validatedInput.sessionId,

            revokedAt,

            reason:
              AUTH_REVOCATION_REASON.LOGOUT,
          },
          transaction
        );

      /**
       * A single family represents one session,
       * regardless of the number of token records.
       */
      return {
        revokedSessions:
          revokedTokens > 0 ? 1 : 0,
      };
    }
  );
}

/**
 * Revokes all existing sessions belonging
 * to the authenticated user.
 *
 * Uses the same user-level lock as login
 * and refresh token rotation.
 */
export async function logoutAll(
  input: unknown
): Promise<LogoutResult> {
  const validatedInput =
    validateLogoutAllInput(input);

  return withUserAuthTransaction(
    validatedInput.userId,

    async (transaction) => {
      /**
       * Identify distinct unrevoked session
       * families before revoking their tokens.
       *
       * This ensures the returned count
       * represents sessions rather than
       * individual refresh token records.
       */
      const sessionFamilies =
        await transaction.refreshToken.findMany({
          where: {
            userId: validatedInput.userId,
            revokedAt: null,
          },

          distinct: ["familyId"],

          select: {
            familyId: true,
          },
        });

      const revokedAt = new Date();

      await revokeAllUserSessions(
        {
          userId: validatedInput.userId,

          revokedAt,

          reason:
            AUTH_REVOCATION_REASON.LOGOUT,
        },
        transaction
      );

      return {
        revokedSessions:
          sessionFamilies.length,
      };
    }
  );
}