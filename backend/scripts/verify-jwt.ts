import jwt from "jsonwebtoken";
import { randomUUID, randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";

import {
  JWT_ACCESS_CONFIG,
  getJwtAccessSecret,
} from "../src/config/jwt.config";

import {
  generateAccessToken,
  verifyAccessToken,
} from "../src/modules/auth/utils/jwt.util";

import { AppError } from "../src/errors/AppError";

// ==========================================
// WorkSphere JWT Security Verification
// ==========================================

interface VerificationResult {
  check: string;
  passed: boolean;
}

const results: VerificationResult[] = [];

function check(
  name: string,
  passed: boolean
): void {
  results.push({
    check: name,
    passed,
  });
}

function expectRejection(
  name: string,
  token: string,
  expectedCode: string = "INVALID_ACCESS_TOKEN"
): void {
  try {
    verifyAccessToken(token);

    check(name, false);
  } catch (error) {
    check(
      name,
      error instanceof AppError &&
        error.statusCode === 401 &&
        error.code === expectedCode
    );
  }
}

function main(): void {
  const startedAt = performance.now();

  const userId = randomUUID();
  const sessionId = randomUUID();

  const first = generateAccessToken({
    userId,
    sessionId,
  });

  const second = generateAccessToken({
    userId,
    sessionId,
  });

  const verified = verifyAccessToken(
    first.accessToken
  );

  const decoded = jwt.decode(
    first.accessToken,
    { complete: true }
  );

  // ========================================
  // 1. Valid token verification
  // ========================================

  check(
    "Valid token accepted",
    verified.userId === userId
  );

  check(
    "Session identity matches",
    verified.sessionId === sessionId
  );

  check(
    "Bearer token response",
    first.tokenType === "Bearer"
  );

  check(
    "Configured token lifetime",
    verified.expiresAt - verified.issuedAt ===
      JWT_ACCESS_CONFIG.expiresInSeconds
  );

  check(
    "HS256 signing algorithm",
    decoded?.header.alg === "HS256"
  );

  check(
    "JWT header type",
    decoded?.header.typ === "JWT"
  );

  check(
    "Unique access tokens",
    first.accessToken !== second.accessToken
  );

  check(
    "Unique token identifiers",
    verified.tokenId !==
      verifyAccessToken(second.accessToken).tokenId
  );

  check(
    "Token size within configured limit",
    Buffer.byteLength(
      first.accessToken,
      "utf8"
    ) <= JWT_ACCESS_CONFIG.maxTokenBytes
  );

  // ========================================
  // 2. Create synthetic test claims
  // ========================================

  const now = Math.floor(Date.now() / 1000);

  const payload = {
    sub: userId,
    sid: sessionId,
    jti: randomUUID(),
    tokenType: "access",
    iss: JWT_ACCESS_CONFIG.issuer,
    aud: JWT_ACCESS_CONFIG.audience,
    iat: now,
    exp: now + JWT_ACCESS_CONFIG.expiresInSeconds,
  };

  function sign(
    claims: Record<string, unknown>
  ): string {
    return jwt.sign(
      claims,
      getJwtAccessSecret(),
      {
        algorithm: "HS256",
      }
    );
  }

  // ========================================
  // 3. Signature security
  // ========================================

  const parts = first.accessToken.split(".");
  const signature = parts[2]!;

  parts[2] =
    (signature[0] === "A" ? "B" : "A") +
    signature.slice(1);

  expectRejection(
    "Tampered signature rejected",
    parts.join(".")
  );

  const payloadParts =
    first.accessToken.split(".");

  payloadParts[1] = Buffer.from(
    JSON.stringify({
      ...payload,
      sub: randomUUID(),
    })
  ).toString("base64url");

  expectRejection(
    "Tampered payload rejected",
    payloadParts.join(".")
  );

  expectRejection(
    "Wrong signing key rejected",
    jwt.sign(payload, randomBytes(32), {
      algorithm: "HS256",
    })
  );

  expectRejection(
    "HS512 algorithm rejected",
    jwt.sign(payload, getJwtAccessSecret(), {
      algorithm: "HS512",
    })
  );

  expectRejection(
    "Unsigned token rejected",
    jwt.sign(payload, null, {
      algorithm: "none",
    })
  );

  // ========================================
  // 4. Claims validation
  // ========================================

  expectRejection(
    "Wrong issuer rejected",
    sign({
      ...payload,
      iss: "invalid-issuer",
    })
  );

  expectRejection(
    "Wrong audience rejected",
    sign({
      ...payload,
      aud: "invalid-audience",
    })
  );

  expectRejection(
    "Wrong token type rejected",
    sign({
      ...payload,
      tokenType: "refresh",
    })
  );

  expectRejection(
    "Invalid user UUID rejected",
    sign({
      ...payload,
      sub: "invalid-user",
    })
  );

  expectRejection(
    "Invalid session UUID rejected",
    sign({
      ...payload,
      sid: "invalid-session",
    })
  );

  expectRejection(
    "Unexpected role claim rejected",
    sign({
      ...payload,
      role: "ADMIN",
    })
  );

  // ========================================
  // 5. Temporal security
  // ========================================

  expectRejection(
    "Expired token rejected",
    sign({
      ...payload,
      iat: now - 900,
      exp: now - 1,
    }),
    "ACCESS_TOKEN_EXPIRED"
  );

  expectRejection(
    "Future issued-at rejected",
    sign({
      ...payload,
      iat: now + 60,
    })
  );

  expectRejection(
    "Excessive token lifetime rejected",
    sign({
      ...payload,
      exp:
        now +
        JWT_ACCESS_CONFIG.expiresInSeconds +
        60,
    })
  );

  // ========================================
  // 6. Invalid token formats
  // ========================================

  expectRejection(
    "Malformed token rejected",
    "invalid-token"
  );

  expectRejection(
    "Empty token rejected",
    ""
  );

  expectRejection(
    "Oversized token rejected",
    "a".repeat(
      JWT_ACCESS_CONFIG.maxTokenBytes + 1
    ) + ".b.c"
  );

  // ========================================
  // 7. Verification report
  // ========================================

  const passed = results.filter(
    (result) => result.passed
  ).length;

  const failed = results.length - passed;

  console.table(results);

  console.log({
    totalChecks: results.length,
    passed,
    failed,
    durationMs: Number(
      (performance.now() - startedAt).toFixed(2)
    ),
  });

  if (failed > 0) {
    console.error(
      "JWT security verification failed"
    );

    process.exitCode = 1;

    return;
  }

  console.log(
    "All JWT security verification checks passed"
  );
}

try {
  main();
} catch {
  console.error(
    "Unexpected JWT verification script failure"
  );

  process.exitCode = 1;
}