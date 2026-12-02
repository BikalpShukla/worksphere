import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { AppError } from "../../../errors/AppError";

import {
  verifyAccessToken,
} from "../utils/jwt.util";

import {
  findActiveSession,
} from "../repositories/refresh-token.repository";

import type {
  AuthContext,
} from "../types/auth-context.types";

// ==========================================
// 1. Authentication errors
// ==========================================

function authenticationRequired(): AppError {
  return new AppError(
    "Authentication is required",
    401,
    "AUTHENTICATION_REQUIRED"
  );
}

function invalidAccessToken(): AppError {
  return new AppError(
    "Invalid access token",
    401,
    "INVALID_ACCESS_TOKEN"
  );
}

function invalidSession(): AppError {
  return new AppError(
    "Authentication session is invalid or expired",
    401,
    "INVALID_AUTHENTICATION_SESSION"
  );
}

// ==========================================
// 2. Extract Bearer token
// ==========================================

export function extractBearerToken(
  authorization: string | undefined
): string {
  if (!authorization) {
    throw authenticationRequired();
  }

  const match = /^Bearer ([^\s,]+)$/i.exec(
    authorization
  );

  const token = match?.[1];

  if (
    !token ||
    Buffer.byteLength(token, "utf8") > 4096
  ) {
    throw invalidAccessToken();
  }

  return token;
}

// ==========================================
// 3. Authenticate request
// ==========================================

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const accessToken = extractBearerToken(
      req.get("Authorization")
    );

    const identity = verifyAccessToken(
      accessToken
    );

    const session = await findActiveSession({
      userId: identity.userId,
      familyId: identity.sessionId,
      currentTime: new Date(),
    });

    if (
      !session ||
      session.userId !== identity.userId ||
      session.familyId !== identity.sessionId ||
      session.user.id !== identity.userId ||
      !session.user.isActive ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw invalidSession();
    }

    if (
      identity.expiresAt <=
      Math.floor(Date.now() / 1000)
    ) {
      throw new AppError(
        "Access token has expired",
        401,
        "ACCESS_TOKEN_EXPIRED"
      );
    }

    req.auth = {
      userId: identity.userId,

      sessionId: identity.sessionId,

      tokenId: identity.tokenId,

      issuedAt: identity.issuedAt,

      expiresAt: identity.expiresAt,

      user: session.user,
    };

    next();
  } catch (error) {
    next(error);
  }
}

// ==========================================
// 4. Retrieve trusted authentication context
// ==========================================

export function requireAuthContext(
  req: Request
): AuthContext {
  if (!req.auth) {
    throw authenticationRequired();
  }

  return req.auth;
}