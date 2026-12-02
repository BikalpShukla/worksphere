import type {
  Request,
  Response,
} from "express";

import { login } from "../services/session.service";

import { refresh } from "../services/refresh.service";

import {
  logout,
  logoutAll,
} from "../services/logout.service";

import {
  setRefreshTokenCookie,
  getRefreshTokenCookie,
  clearRefreshTokenCookie,
} from "../utils/auth-cookie.util";

import {
  requireAuthContext,
} from "../middlewares/authenticate.middleware";

import { AppError } from "../../../errors/AppError";

import type {
  LoginHttpResponse,
  RefreshHttpResponse,
  LogoutHttpResponse,
} from "../types/auth-http.types";

import type {
  AuthSessionResult,
  AuthPublicResponse,
} from "../types/auth-service.types";

// ==========================================
// 1. Safe public response
// ==========================================

function toPublicResponse(
  session: AuthSessionResult
): AuthPublicResponse {
  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      isPlatformAdmin: session.user.isPlatformAdmin,
      isActive: session.user.isActive,
      emailVerifiedAt: session.user.emailVerifiedAt,
    },

    sessionId: session.sessionId,

    accessToken: session.tokens.accessToken,

    tokenType: session.tokens.tokenType,

    expiresIn: session.tokens.expiresIn,
  };
}

// ==========================================
// 2. Login controller
// ==========================================

export async function loginController(
  req: Request,
  res: Response<LoginHttpResponse>
): Promise<void> {
  if (!req.is("application/json")) {
    throw new AppError(
      "Content-Type must be application/json",
      415,
      "UNSUPPORTED_MEDIA_TYPE"
    );
  }

  const session = await login(req.body);

  setRefreshTokenCookie(
    res,
    session.tokens.refreshToken,
    session.tokens.refreshTokenExpiresAt
  );

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: toPublicResponse(session),
  });
}

// ==========================================
// 3. Refresh controller
// ==========================================

export async function refreshController(
  req: Request,
  res: Response<RefreshHttpResponse>
): Promise<void> {
  try {
    const refreshToken =
      getRefreshTokenCookie(req);

    if (!refreshToken) {
      throw new AppError(
        "Invalid refresh token",
        401,
        "INVALID_REFRESH_TOKEN"
      );
    }

    const session = await refresh({
      refreshToken,
    });

    setRefreshTokenCookie(
      res,
      session.tokens.refreshToken,
      session.tokens.refreshTokenExpiresAt
    );

    res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      data: toPublicResponse(session),
    });
  } catch (error) {
    if (
      error instanceof AppError &&
      error.statusCode === 401
    ) {
      clearRefreshTokenCookie(res);
    }

    throw error;
  }
}

// ==========================================
// 4. Logout current session
// ==========================================

export async function logoutController(
  req: Request,
  res: Response<LogoutHttpResponse>
): Promise<void> {
  const auth = requireAuthContext(req);

  const result = await logout({
    userId: auth.userId,
    sessionId: auth.sessionId,
  });

  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: "Logout successful",
    data: {
      revokedSessions: result.revokedSessions,
    },
  });
}

// ==========================================
// 5. Logout all sessions
// ==========================================

export async function logoutAllController(
  req: Request,
  res: Response<LogoutHttpResponse>
): Promise<void> {
  const auth = requireAuthContext(req);

  const result = await logoutAll({
    userId: auth.userId,
  });

  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: "All sessions logged out successfully",
    data: {
      revokedSessions: result.revokedSessions,
    },
  });
}