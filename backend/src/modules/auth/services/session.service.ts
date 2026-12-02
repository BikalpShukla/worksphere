import { AppError } from "../../../errors/AppError";

import {
  findUserByEmail,
} from "../repositories/user.repository";

import {
  createRefreshToken,
} from "../repositories/refresh-token.repository";

import {
  withUserAuthTransaction,
} from "../utils/auth-transaction.util";

import {
  generateAccessToken,
} from "../utils/jwt.util";

import {
  generateRefreshTokenSession,
} from "../utils/refresh-token.util";

import {
  verifyCredentials,
} from "./credential.service";

import type {
  AuthUserCredentials,
} from "../types/auth-repository.types";

import type {
  AuthenticatedUser,
  AuthSessionResult,
} from "../types/auth-service.types";

/**
 * Creates a generic authentication error.
 */
function invalidCredentials(): AppError {
  return new AppError(
    "Invalid authentication credentials",
    401,
    "INVALID_AUTHENTICATION_CREDENTIALS"
  );
}

/**
 * Explicitly maps internal user credentials
 * to safe public authentication information.
 *
 * Password hashes must never be included.
 */
export function toAuthenticatedUser(
  user: AuthUserCredentials
): AuthenticatedUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    isActive: user.isActive,
    emailVerifiedAt: user.emailVerifiedAt,
  };
}

/**
 * Authenticates a user and creates a new session.
 *
 * Password verification is performed outside
 * the database transaction to avoid holding
 * a database lock during expensive hashing.
 *
 * The user's credentials and account status
 * are checked again after acquiring the lock.
 */
export async function login(
  input: unknown
): Promise<AuthSessionResult> {
  const verifiedCredentials =
    await verifyCredentials(input);

  const verifiedUser =
    verifiedCredentials.user;

  return withUserAuthTransaction(
    verifiedUser.id,
    async (transaction, lockedUser) => {
      /**
       * Reject inactive accounts after
       * acquiring the user-level lock.
       */
      if (!lockedUser.isActive) {
        throw invalidCredentials();
      }

      /**
       * Retrieve the latest credential state.
       */
      const currentUser =
        await findUserByEmail(
          verifiedUser.email,
          transaction
        );

      /**
       * Prevent session creation using stale
       * credentials or an inactive account.
       */
      if (
        !currentUser ||
        currentUser.id !== verifiedUser.id ||
        !currentUser.isActive ||
        currentUser.passwordHash !==
          verifiedUser.passwordHash
      ) {
        throw invalidCredentials();
      }

      /**
       * Generate a new refresh token family.
       *
       * The family ID remains stable throughout
       * subsequent refresh token rotations.
       */
      const refreshSession =
        generateRefreshTokenSession();

      /**
       * Persist only the refresh token hash.
       */
      const storedRefreshToken =
        await createRefreshToken(
          {
            userId: currentUser.id,
            familyId: refreshSession.familyId,
            tokenHash: refreshSession.tokenHash,
            expiresAt: refreshSession.expiresAt,
          },
          transaction
        );

      /**
       * Generate a short-lived JWT access token.
       *
       * The session identifier is the refresh
       * token family ID, not the token record ID.
       */
      const accessToken = generateAccessToken({
        userId: currentUser.id,
        sessionId: refreshSession.familyId,
      });

      /**
       * Return the internal authentication
       * result only after transaction commit.
       */
      return {
        user: toAuthenticatedUser(currentUser),

        sessionId: refreshSession.familyId,

        tokens: {
          accessToken: accessToken.accessToken,
          tokenType: accessToken.tokenType,
          expiresIn: accessToken.expiresIn,

          refreshToken:
            refreshSession.refreshToken,

          refreshTokenExpiresAt:
            storedRefreshToken.expiresAt,
        },
      };
    }
  );
}