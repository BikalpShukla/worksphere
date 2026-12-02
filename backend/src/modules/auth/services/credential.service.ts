import { randomBytes } from "node:crypto";

import { AppError } from "../../../errors/AppError";

import { findUserByEmail } from "../repositories/user.repository";

import {
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
} from "../utils/password.util";

import { validateLoginInput } from "../validations/auth.validation";

import type {
  VerifiedCredentials,
} from "../types/auth-service.types";

/**
 * Cached dummy password hash.
 *
 * Used when an email address does not exist,
 * reducing authentication timing differences.
 */
let dummyPasswordHashPromise:
  | Promise<string>
  | undefined;

/**
 * Returns a generic authentication error.
 *
 * The response must not reveal whether an
 * account exists, is inactive, or has an
 * incorrect password.
 */
function invalidCredentials(): AppError {
  return new AppError(
    "Invalid authentication credentials",
    401,
    "INVALID_AUTHENTICATION_CREDENTIALS"
  );
}

/**
 * Initializes and caches a dummy Argon2id hash.
 *
 * Concurrent initialization requests share
 * the same promise.
 *
 * Failed initialization clears the cached
 * promise so a later request can retry.
 */
export function initializeCredentialVerification(): Promise<string> {
  if (!dummyPasswordHashPromise) {
    const dummyPassword = randomBytes(32).toString("hex");

    dummyPasswordHashPromise = hashPassword(
      dummyPassword
    ).catch((error: unknown) => {
      dummyPasswordHashPromise = undefined;

      throw error;
    });
  }

  return dummyPasswordHashPromise;
}

/**
 * Verifies user credentials.
 *
 * Unknown users are checked against a dummy
 * password hash instead of returning early.
 *
 * This function does not create sessions or
 * modify database records.
 */
export async function verifyCredentials(
  input: unknown
): Promise<VerifiedCredentials> {
  const credentials = validateLoginInput(input);

  const dummyPasswordHash =
    await initializeCredentialVerification();

  const user = await findUserByEmail(
    credentials.email
  );

  const passwordHash =
    user?.passwordHash ?? dummyPasswordHash;

  const passwordMatches = await verifyPassword(
    credentials.password,
    passwordHash
  );

  if (
    !user ||
    !passwordMatches ||
    !user.isActive
  ) {
    throw invalidCredentials();
  }

  return {
    user,
  };
}

/**
 * Determines whether the verified password
 * should be rehashed using current settings.
 *
 * Hash updates are handled by the authentication
 * service inside the appropriate transaction.
 */
export function shouldRehashCredentials(
  credentials: VerifiedCredentials
): boolean {
  return needsPasswordRehash(
    credentials.user.passwordHash
  );
}