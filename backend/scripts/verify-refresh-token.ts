import { createHash } from "node:crypto";

import { performance } from "node:perf_hooks";

import {
  REFRESH_TOKEN_CONFIG,
} from "../src/config/refresh-token.config";

import {
  AppError,
} from "../src/errors/AppError";

import {
  isValidRefreshToken,
  isValidRefreshTokenHash,
  hashRefreshToken,
  verifyRefreshTokenHash,
  calculateRefreshTokenExpiry,
  isRefreshTokenExpired,
  generateRefreshToken,
  generateRefreshTokenSession,
} from "../src/modules/auth/utils/refresh-token.util";

// ==========================================
// Verification Types
// ==========================================

interface VerificationResult {
  readonly check: string;
  readonly passed: boolean;
}

const results: VerificationResult[] = [];

// ==========================================
// Verification Helpers
// ==========================================

function check(
  name: string,
  condition: boolean
): void {
  results.push({
    check: name,
    passed: condition,
  });
}

function checkExpectedError(
  name: string,
  callback: () => unknown,
  expectedCode: string,
  expectedStatus: number
): void {
  try {
    callback();

    check(name, false);
  } catch (error: unknown) {
    check(
      name,
      error instanceof AppError &&
        error.code === expectedCode &&
        error.statusCode === expectedStatus
    );
  }
}

// ==========================================
// Main Security Verification
// ==========================================

function main(): void {
  const startedAt = performance.now();

  // ========================================
  // 1. Configuration Verification
  // ========================================

  check(
    "Configuration is frozen",
    Object.isFrozen(REFRESH_TOKEN_CONFIG)
  );

  check(
    "256-bit random token configuration",
    REFRESH_TOKEN_CONFIG.randomBytes === 32
  );

  check(
    "SHA-256 hashing configuration",
    REFRESH_TOKEN_CONFIG.hashAlgorithm ===
      "sha256"
  );

  // ========================================
  // 2. Actual Session Generation
  // ========================================

  const beforeGeneration = Date.now();

  const session =
    generateRefreshTokenSession();

  const afterGeneration = Date.now();

  check(
    "Valid refresh token format",
    isValidRefreshToken(
      session.refreshToken
    )
  );

  check(
    "Valid refresh token hash format",
    isValidRefreshTokenHash(
      session.tokenHash
    )
  );

  check(
    "64-character raw token",
    session.refreshToken.length === 64
  );

  check(
    "64-character token hash",
    session.tokenHash.length === 64
  );

  check(
    "Valid UUID v4 session family",
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      session.familyId
    )
  );

  check(
    "Raw token differs from stored hash",
    session.refreshToken !==
      session.tokenHash
  );

  // ========================================
  // 3. Actual Hashing Verification
  // ========================================

  const independentHash = createHash(
    "sha256"
  )
    .update(
      session.refreshToken,
      "utf8"
    )
    .digest("hex");

  check(
    "Independent SHA-256 hash matches",
    independentHash ===
      session.tokenHash
  );

  check(
    "Correct token accepted",
    verifyRefreshTokenHash(
      session.refreshToken,
      session.tokenHash
    )
  );

  const otherSession =
    generateRefreshTokenSession();

  check(
    "Wrong token rejected",
    !verifyRefreshTokenHash(
      otherSession.refreshToken,
      session.tokenHash
    )
  );

  const tamperedToken =
    (
      session.refreshToken[0] === "a"
        ? "b"
        : "a"
    ) + session.refreshToken.slice(1);

  check(
    "Tampered token rejected",
    !verifyRefreshTokenHash(
      tamperedToken,
      session.tokenHash
    )
  );

  const tamperedHash =
    (
      session.tokenHash[0] === "a"
        ? "b"
        : "a"
    ) + session.tokenHash.slice(1);

  check(
    "Tampered hash rejected",
    !verifyRefreshTokenHash(
      session.refreshToken,
      tamperedHash
    )
  );

  check(
    "Deterministic token hashing",
    hashRefreshToken(
      session.refreshToken
    ) === session.tokenHash
  );

  // ========================================
  // 4. Invalid Input Verification
  // ========================================

  check(
    "Empty token rejected",
    !isValidRefreshToken("")
  );

  check(
    "Oversized token rejected",
    !isValidRefreshToken(
      "a".repeat(4096)
    )
  );

  check(
    "Non-hexadecimal token rejected",
    !isValidRefreshToken(
      "g".repeat(64)
    )
  );

  check(
    "Uppercase token rejected",
    !isValidRefreshToken(
      "A".repeat(64)
    )
  );

  check(
    "Trailing newline rejected",
    !isValidRefreshToken(
      "a".repeat(63) + "\n"
    )
  );

  check(
    "Malformed stored hash rejected",
    !verifyRefreshTokenHash(
      session.refreshToken,
      "invalid-hash"
    )
  );

  checkExpectedError(
    "Invalid hashing input safely rejected",
    () => hashRefreshToken("invalid"),
    "INVALID_REFRESH_TOKEN",
    401
  );

  // ========================================
  // 5. Expiration Verification
  // ========================================

  const ttlMilliseconds =
    REFRESH_TOKEN_CONFIG.expiresInSeconds *
    1000;

  check(
    "Configured session lifetime",
    session.expiresAt.getTime() >=
      beforeGeneration + ttlMilliseconds &&
      session.expiresAt.getTime() <=
        afterGeneration + ttlMilliseconds
  );

  check(
    "New session is not expired",
    !isRefreshTokenExpired(
      session.expiresAt
    )
  );

  check(
    "Past expiration rejected",
    isRefreshTokenExpired(
      new Date(Date.now() - 1000)
    )
  );

  check(
    "Exact expiration boundary rejected",
    isRefreshTokenExpired(
      session.expiresAt,
      session.expiresAt
    )
  );

  checkExpectedError(
    "Invalid expiration safely rejected",
    () =>
      isRefreshTokenExpired(
        new Date(NaN)
      ),
    "INVALID_REFRESH_TOKEN_EXPIRATION",
    500
  );

  // ========================================
  // 6. Rotation Deadline Verification
  // ========================================

  const deadline = new Date(
    Date.now() + 30 * 60 * 1000
  );

  const rotated =
    generateRefreshToken(deadline);

  check(
    "Rotation generates a new token",
    rotated.refreshToken !==
      session.refreshToken
  );

  check(
    "Rotation preserves absolute deadline",
    rotated.expiresAt.getTime() ===
      deadline.getTime()
  );

  const secondRotation =
    generateRefreshToken(
      rotated.expiresAt
    );

  check(
    "Repeated rotation preserves deadline",
    secondRotation.expiresAt.getTime() ===
      deadline.getTime()
  );

  const laterDeadline = new Date(
    Date.now() +
      ttlMilliseconds +
      86400000
  );

  const beforeCappedGeneration =
    Date.now();

  const cappedToken =
    generateRefreshToken(laterDeadline);

  const afterCappedGeneration =
    Date.now();

  check(
    "Session lifetime cannot exceed configured TTL",
    cappedToken.expiresAt.getTime() >=
      beforeCappedGeneration +
        ttlMilliseconds &&
      cappedToken.expiresAt.getTime() <=
        afterCappedGeneration +
          ttlMilliseconds
  );

  checkExpectedError(
    "Expired session rotation rejected",
    () =>
      generateRefreshToken(
        new Date(Date.now() - 1000)
      ),
    "REFRESH_TOKEN_EXPIRED",
    401
  );

  checkExpectedError(
    "Invalid issuance time rejected",
    () =>
      calculateRefreshTokenExpiry(
        new Date(NaN)
      ),
    "INVALID_REFRESH_TOKEN_ISSUED_AT",
    500
  );

  // ========================================
  // 7. Token Uniqueness Verification
  // ========================================

  const sampleSize = 1000;

  const tokens = new Set<string>();

  const hashes = new Set<string>();

  const families = new Set<string>();

  let allHashesMatch = true;

  for (
    let index = 0;
    index < sampleSize;
    index++
  ) {
    const generated =
      generateRefreshTokenSession();

    tokens.add(
      generated.refreshToken
    );

    hashes.add(
      generated.tokenHash
    );

    families.add(
      generated.familyId
    );

    if (
      !verifyRefreshTokenHash(
        generated.refreshToken,
        generated.tokenHash
      )
    ) {
      allHashesMatch = false;
    }
  }

  check(
    "1000 unique refresh tokens",
    tokens.size === sampleSize
  );

  check(
    "1000 unique token hashes",
    hashes.size === sampleSize
  );

  check(
    "1000 unique session families",
    families.size === sampleSize
  );

  check(
    "All 1000 token hashes verified",
    allHashesMatch
  );

  // ========================================
  // 8. Verification Summary
  // ========================================

  const passed = results.filter(
    (result) => result.passed
  ).length;

  const failed =
    results.length - passed;

  const durationMs = Number(
    (
      performance.now() - startedAt
    ).toFixed(2)
  );

  console.table(results);

  console.log({
    totalChecks: results.length,
    passed,
    failed,
    sampleSize,
    durationMs,
  });

  if (failed > 0) {
    console.error(
      "Refresh token security verification failed"
    );

    process.exitCode = 1;

    return;
  }

  console.log(
    "All refresh token security verification checks passed"
  );
}

// ==========================================
// Safe Execution
// ==========================================

try {
  main();
} catch {
  console.error(
    "Unexpected refresh token verification failure"
  );

  process.exitCode = 1;
}