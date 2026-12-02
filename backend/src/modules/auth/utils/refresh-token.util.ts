import {
  randomBytes,
  randomUUID,
  createHash,
  timingSafeEqual,
} from "node:crypto";

import {
  REFRESH_TOKEN_CONFIG,
} from "../../../config/refresh-token.config";

import {
  AppError,
} from "../../../errors/AppError";

import type {
  RefreshTokenResult,
  RefreshTokenSessionResult,
} from "../types/refresh-token.types";

// ==========================================
// 1. Refresh Token Format Validation
// ==========================================

export function isValidRefreshToken(
  token: unknown
): token is string {
  return (
    typeof token === "string" &&
    token.length ===
      REFRESH_TOKEN_CONFIG.tokenLength &&
    !/[^0-9a-f]/.test(token)
  );
}

// ==========================================
// 2. Refresh Token Hash Validation
// ==========================================

export function isValidRefreshTokenHash(
  tokenHash: unknown
): tokenHash is string {
  return (
    typeof tokenHash === "string" &&
    tokenHash.length ===
      REFRESH_TOKEN_CONFIG.hashLength &&
    !/[^0-9a-f]/.test(tokenHash)
  );
}

// ==========================================
// 3. Refresh Token Hashing
// ==========================================

export function hashRefreshToken(
  token: string
): string {
  if (!isValidRefreshToken(token)) {
    throw new AppError(
      "Invalid refresh token",
      401,
      "INVALID_REFRESH_TOKEN"
    );
  }

  try {
    const tokenHash = createHash(
      REFRESH_TOKEN_CONFIG.hashAlgorithm
    )
      .update(token, "utf8")
      .digest(
        REFRESH_TOKEN_CONFIG.hashEncoding
      );

    if (
      !isValidRefreshTokenHash(tokenHash)
    ) {
      throw new Error(
        "Invalid generated token hash"
      );
    }

    return tokenHash;
  } catch {
    throw new AppError(
      "Refresh token hashing failed",
      500,
      "REFRESH_TOKEN_HASHING_FAILED"
    );
  }
}

// ==========================================
// 4. Refresh Token Hash Verification
// ==========================================

export function verifyRefreshTokenHash(
  token: string,
  tokenHash: string
): boolean {
  if (
    !isValidRefreshToken(token) ||
    !isValidRefreshTokenHash(tokenHash)
  ) {
    return false;
  }

  try {
    const calculatedHash =
      hashRefreshToken(token);

    const calculatedBuffer = Buffer.from(
      calculatedHash,
      REFRESH_TOKEN_CONFIG.hashEncoding
    );

    const storedBuffer = Buffer.from(
      tokenHash,
      REFRESH_TOKEN_CONFIG.hashEncoding
    );

    return timingSafeEqual(
      calculatedBuffer,
      storedBuffer
    );
  } catch {
    throw new AppError(
      "Refresh token verification failed",
      500,
      "REFRESH_TOKEN_VERIFICATION_FAILED"
    );
  }
}

// ==========================================
// 5. Refresh Token Expiration Calculation
// ==========================================

export function calculateRefreshTokenExpiry(
  issuedAt: Date = new Date()
): Date {
  if (
    !(issuedAt instanceof Date) ||
    !Number.isFinite(issuedAt.getTime())
  ) {
    throw new AppError(
      "Invalid refresh token issuance time",
      500,
      "INVALID_REFRESH_TOKEN_ISSUED_AT"
    );
  }

  const expiresAt = new Date(
    issuedAt.getTime() +
      REFRESH_TOKEN_CONFIG.expiresInSeconds *
        1000
  );

  if (
    !Number.isFinite(expiresAt.getTime())
  ) {
    throw new AppError(
      "Invalid refresh token expiration",
      500,
      "INVALID_REFRESH_TOKEN_EXPIRATION"
    );
  }

  return expiresAt;
}

// ==========================================
// 6. Refresh Token Expiration Validation
// ==========================================

export function isRefreshTokenExpired(
  expiresAt: Date,
  currentTime: Date = new Date()
): boolean {
  if (
    !(expiresAt instanceof Date) ||
    !Number.isFinite(expiresAt.getTime()) ||
    !(currentTime instanceof Date) ||
    !Number.isFinite(currentTime.getTime())
  ) {
    throw new AppError(
      "Invalid refresh token expiration",
      500,
      "INVALID_REFRESH_TOKEN_EXPIRATION"
    );
  }

  return (
    expiresAt.getTime() <=
    currentTime.getTime()
  );
}

// ==========================================
// 7. Secure Refresh Token Generation
// ==========================================

export function generateRefreshToken(
  sessionExpiresAt?: Date
): RefreshTokenResult {
  const issuedAt = new Date();

  const defaultExpiry =
    calculateRefreshTokenExpiry(issuedAt);

  let expiresAt = defaultExpiry;

  // Preserve absolute session expiration
  // when rotating an existing token.
  if (sessionExpiresAt !== undefined) {
    if (
      isRefreshTokenExpired(
        sessionExpiresAt,
        issuedAt
      )
    ) {
      throw new AppError(
        "Refresh token has expired",
        401,
        "REFRESH_TOKEN_EXPIRED"
      );
    }

    expiresAt = new Date(
      Math.min(
        defaultExpiry.getTime(),
        sessionExpiresAt.getTime()
      )
    );
  }

  try {
    const refreshToken = randomBytes(
      REFRESH_TOKEN_CONFIG.randomBytes
    ).toString(
      REFRESH_TOKEN_CONFIG.encoding
    );

    if (
      !isValidRefreshToken(refreshToken)
    ) {
      throw new Error(
        "Invalid generated refresh token"
      );
    }

    const tokenHash =
      hashRefreshToken(refreshToken);

    return {
      refreshToken,
      tokenHash,
      expiresAt,
    };
  } catch {
    throw new AppError(
      "Refresh token generation failed",
      500,
      "REFRESH_TOKEN_GENERATION_FAILED"
    );
  }
}

// ==========================================
// 8. New Refresh Token Session
// ==========================================

export function generateRefreshTokenSession():
  RefreshTokenSessionResult {
  try {
    const familyId = randomUUID();

    const token = generateRefreshToken();

    return {
      familyId,
      ...token,
    };
  } catch {
    throw new AppError(
      "Refresh token session generation failed",
      500,
      "REFRESH_TOKEN_SESSION_GENERATION_FAILED"
    );
  }
}