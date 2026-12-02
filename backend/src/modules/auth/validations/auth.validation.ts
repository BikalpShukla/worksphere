import { z } from "zod";

import { AppError } from "../../../errors/AppError";

import { isValidRefreshToken } from "../utils/refresh-token.util";

import type {
  LoginInput,
  RefreshSessionInput,
  LogoutInput,
  LogoutAllInput,
} from "../types/auth-service.types";

/**
 * Authentication input validation limits.
 */
export const AUTH_VALIDATION_CONFIG = Object.freeze({
  maxEmailLength: 254,
  maxPasswordBytes: 1024,
});

/**
 * Normalizes email addresses before database lookup.
 *
 * Passwords must never be normalized in this way.
 */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .max(
    AUTH_VALIDATION_CONFIG.maxEmailLength,
    "Email is too long"
  )
  .email("Invalid email address");

/**
 * Validates login passwords without changing
 * their original contents.
 *
 * Password complexity requirements belong to
 * password creation and password change flows.
 */
export const loginPasswordSchema = z
  .string()
  .min(1, "Password is required")
  .refine(
    (password) =>
      Buffer.byteLength(password, "utf8") <=
      AUTH_VALIDATION_CONFIG.maxPasswordBytes,
    {
      message: "Password is too long",
    }
  );

/**
 * Validates UUID-based authentication identifiers.
 */
export const authIdentifierSchema = z.uuid();

/**
 * Validates opaque refresh tokens using the
 * existing refresh token utility.
 */
export const refreshTokenSchema = z
  .string()
  .refine(
    (refreshToken) =>
      isValidRefreshToken(refreshToken),
    {
      message: "Invalid refresh token",
    }
  );

/**
 * Login request validation schema.
 */
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: loginPasswordSchema,
});

/**
 * Refresh session validation schema.
 */
export const refreshSessionSchema = z.strictObject({
  refreshToken: refreshTokenSchema,
});

/**
 * Current session logout validation schema.
 */
export const logoutSchema = z.strictObject({
  userId: authIdentifierSchema,
  sessionId: authIdentifierSchema,
});

/**
 * All-session logout validation schema.
 */
export const logoutAllSchema = z.strictObject({
  userId: authIdentifierSchema,
});

/**
 * Validates and normalizes login credentials.
 *
 * Raw validation errors are deliberately not
 * exposed to prevent sensitive input disclosure.
 */
export function validateLoginInput(
  input: unknown
): LoginInput {
  const result = loginSchema.safeParse(input);

  if (!result.success) {
    throw new AppError(
      "Invalid login input",
      400,
      "INVALID_LOGIN_INPUT"
    );
  }

  return result.data;
}

/**
 * Validates refresh token input.
 */
export function validateRefreshSessionInput(
  input: unknown
): RefreshSessionInput {
  const result =
    refreshSessionSchema.safeParse(input);

  if (!result.success) {
    throw new AppError(
      "Invalid refresh token",
      401,
      "INVALID_REFRESH_TOKEN"
    );
  }

  return result.data;
}

/**
 * Validates authenticated session identity
 * before revoking the current session.
 */
export function validateLogoutInput(
  input: unknown
): LogoutInput {
  const result = logoutSchema.safeParse(input);

  if (!result.success) {
    throw new AppError(
      "Invalid authentication credentials",
      401,
      "INVALID_AUTHENTICATION_CREDENTIALS"
    );
  }

  return result.data;
}

/**
 * Validates user identity before revoking
 * all sessions belonging to that user.
 */
export function validateLogoutAllInput(
  input: unknown
): LogoutAllInput {
  const result = logoutAllSchema.safeParse(input);

  if (!result.success) {
    throw new AppError(
      "Invalid authentication credentials",
      401,
      "INVALID_AUTHENTICATION_CREDENTIALS"
    );
  }

  return result.data;
}