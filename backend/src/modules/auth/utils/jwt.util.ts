import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  JWT_ACCESS_CONFIG,
  getJwtAccessSecret,
} from "../../../config/jwt.config";

import { AppError } from "../../../errors/AppError";

import type {
  AccessTokenInput,
  AccessTokenPayload,
  AccessTokenResult,
  VerifiedAccessToken,
} from "../types/jwt.types";

// ==========================================
// WorkSphere JWT Access Token Utility
// ==========================================

// ==========================================
// 1. Access token generation input schema
// ==========================================

const accessTokenInputSchema = z.strictObject({
  userId: z.uuid(),

  sessionId: z.uuid(),
});

// ==========================================
// 2. Access token header schema
// ==========================================

const accessTokenHeaderSchema = z.strictObject({
  alg: z.literal(JWT_ACCESS_CONFIG.algorithm),

  typ: z.literal(JWT_ACCESS_CONFIG.headerType),
});

// ==========================================
// 3. Access token payload schema
// ==========================================

const accessTokenPayloadSchema = z.strictObject({
  sub: z.uuid(),

  sid: z.uuid(),

  jti: z.uuid(),

  tokenType: z.literal(
    JWT_ACCESS_CONFIG.tokenType
  ),

  iss: z.literal(
    JWT_ACCESS_CONFIG.issuer
  ),

  aud: z.literal(
    JWT_ACCESS_CONFIG.audience
  ),

  iat: z.number().int().nonnegative(),

  exp: z.number().int().positive(),
});

// ==========================================
// 4. Internal error helpers
// ==========================================

function invalidAccessToken(): AppError {
  return new AppError(
    "Invalid access token",
    401,
    "INVALID_ACCESS_TOKEN"
  );
}

function expiredAccessToken(): AppError {
  return new AppError(
    "Access token has expired",
    401,
    "ACCESS_TOKEN_EXPIRED"
  );
}

// ==========================================
// 5. Token format and size validation
// ==========================================

function isValidTokenFormat(
  token: string
): boolean {
  return (
    typeof token === "string" &&
    token.length > 0 &&
    Buffer.byteLength(token, "utf8") <=
      JWT_ACCESS_CONFIG.maxTokenBytes &&
    /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(
      token
    )
  );
}

// ==========================================
// 6. Generate access token
// ==========================================

export function generateAccessToken(
  input: AccessTokenInput
): AccessTokenResult {
  const parsedInput =
    accessTokenInputSchema.safeParse(input);

  if (!parsedInput.success) {
    throw new AppError(
      "Invalid access token generation input",
      500,
      "INVALID_ACCESS_TOKEN_INPUT"
    );
  }

  const issuedAt = Math.floor(
    Date.now() / 1000
  );

  const payload: AccessTokenPayload = {
    sub: parsedInput.data.userId,

    sid: parsedInput.data.sessionId,

    jti: randomUUID(),

    tokenType: JWT_ACCESS_CONFIG.tokenType,

    iss: JWT_ACCESS_CONFIG.issuer,

    aud: JWT_ACCESS_CONFIG.audience,

    iat: issuedAt,

    exp:
      issuedAt +
      JWT_ACCESS_CONFIG.expiresInSeconds,
  };

  try {
    const accessToken = jwt.sign(
      payload,
      getJwtAccessSecret(),
      {
        algorithm:
          JWT_ACCESS_CONFIG.algorithm,

        header: {
          alg: JWT_ACCESS_CONFIG.algorithm,

          typ: JWT_ACCESS_CONFIG.headerType,
        },
      }
    );

    if (!isValidTokenFormat(accessToken)) {
      throw new Error(
        "Generated token format is invalid"
      );
    }

    return {
      accessToken,

      tokenType: "Bearer",

      expiresIn:
        JWT_ACCESS_CONFIG.expiresInSeconds,
    };
  } catch {
    throw new AppError(
      "Access token generation failed",
      500,
      "ACCESS_TOKEN_GENERATION_FAILED"
    );
  }
}

// ==========================================
// 7. Verify access token
// ==========================================

export function verifyAccessToken(
  token: string
): VerifiedAccessToken {
  if (!isValidTokenFormat(token)) {
    throw invalidAccessToken();
  }

  const currentTime = Math.floor(
    Date.now() / 1000
  );

  let verifiedToken: jwt.Jwt;

  try {
    verifiedToken = jwt.verify(
      token,
      getJwtAccessSecret(),
      {
        algorithms: [
          JWT_ACCESS_CONFIG.algorithm,
        ],

        issuer:
          JWT_ACCESS_CONFIG.issuer,

        audience:
          JWT_ACCESS_CONFIG.audience,

        clockTolerance:
          JWT_ACCESS_CONFIG.clockToleranceSeconds,

        clockTimestamp: currentTime,

        ignoreExpiration: false,

        ignoreNotBefore: false,

        complete: true,
      }
    );
  } catch (error) {
    if (
      error instanceof jwt.TokenExpiredError
    ) {
      throw expiredAccessToken();
    }

    if (
      error instanceof jwt.JsonWebTokenError
    ) {
      throw invalidAccessToken();
    }

    throw new AppError(
      "Access token verification failed",
      500,
      "ACCESS_TOKEN_VERIFICATION_FAILED"
    );
  }

  // ========================================
  // 8. Runtime header validation
  // ========================================

  const parsedHeader =
    accessTokenHeaderSchema.safeParse(
      verifiedToken.header
    );

  if (!parsedHeader.success) {
    throw invalidAccessToken();
  }

  // ========================================
  // 9. Runtime payload validation
  // ========================================

  const parsedPayload =
    accessTokenPayloadSchema.safeParse(
      verifiedToken.payload
    );

  if (!parsedPayload.success) {
    throw invalidAccessToken();
  }

  const payload = parsedPayload.data;

  // ========================================
  // 10. Temporal claims validation
  // ========================================

  if (
    payload.iat >
    currentTime +
      JWT_ACCESS_CONFIG.clockToleranceSeconds
  ) {
    throw invalidAccessToken();
  }

  if (payload.exp <= payload.iat) {
    throw invalidAccessToken();
  }

  const tokenLifetime =
    payload.exp - payload.iat;

  if (
    tokenLifetime >
    JWT_ACCESS_CONFIG.expiresInSeconds
  ) {
    throw invalidAccessToken();
  }

  if (
    payload.exp <=
    currentTime -
      JWT_ACCESS_CONFIG.clockToleranceSeconds
  ) {
    throw expiredAccessToken();
  }

  // ========================================
  // 11. Return verified identity
  // ========================================

  return {
    userId: payload.sub,

    sessionId: payload.sid,

    tokenId: payload.jti,

    issuedAt: payload.iat,

    expiresAt: payload.exp,
  };
}