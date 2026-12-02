import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import request from "supertest";

import app from "../src/app";
import { env } from "../src/config/env";
import { AppError } from "../src/errors/AppError";

import {
  login,
} from "../src/modules/auth/services/session.service";

import {
  refresh,
} from "../src/modules/auth/services/refresh.service";

import {
  logout,
  logoutAll,
} from "../src/modules/auth/services/logout.service";

import {
  verifyAccessToken,
} from "../src/modules/auth/utils/jwt.util";

import {
  findActiveSession,
} from "../src/modules/auth/repositories/refresh-token.repository";

import type {
  AuthSessionResult,
} from "../src/modules/auth/types/auth-service.types";

vi.mock(
  "../src/modules/auth/services/session.service",
  () => ({
    login: vi.fn(),
  })
);

vi.mock(
  "../src/modules/auth/services/refresh.service",
  () => ({
    refresh: vi.fn(),
  })
);

vi.mock(
  "../src/modules/auth/services/logout.service",
  () => ({
    logout: vi.fn(),
    logoutAll: vi.fn(),
  })
);

vi.mock(
  "../src/modules/auth/utils/jwt.util",
  () => ({
    verifyAccessToken: vi.fn(),
  })
);

vi.mock(
  "../src/modules/auth/repositories/refresh-token.repository",
  () => ({
    findActiveSession: vi.fn(),
  })
);

vi.mock(
  "../src/modules/auth/middlewares/auth-rate-limit.middleware",
  () => ({
    authRateLimiter: (
      _req: unknown,
      _res: unknown,
      next: () => void
    ) => next(),
  })
);

const loginMock = vi.mocked(login);
const refreshMock = vi.mocked(refresh);
const logoutMock = vi.mocked(logout);
const logoutAllMock = vi.mocked(logoutAll);
const verifyMock = vi.mocked(verifyAccessToken);
const sessionMock = vi.mocked(findActiveSession);

const BASE = "/api/v1/auth";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const TOKEN_ID = "33333333-3333-4333-8333-333333333333";
const RECORD_ID = "44444444-4444-4444-8444-444444444444";

const REFRESH_TOKEN = "a".repeat(64);
const ROTATED_TOKEN = "b".repeat(64);

const credentials = {
  email: "test@worksphere.example",
  password: "Test-Password@123",
};

const user = {
  id: USER_ID,
  name: "Test User",
  email: credentials.email,
  isPlatformAdmin: false,
  isActive: true,
  emailVerifiedAt: new Date(
    "2026-01-01T00:00:00.000Z"
  ),
};

function createSession(
  refreshToken = REFRESH_TOKEN
): AuthSessionResult {
  return {
    user: { ...user },
    sessionId: SESSION_ID,
    tokens: {
      accessToken: "test-access-token",
      tokenType: "Bearer",
      expiresIn: 900,
      refreshToken,
      refreshTokenExpiresAt: new Date(
        Date.now() + 604800000
      ),
    },
  };
}

beforeEach(() => {
  vi.resetAllMocks();

  loginMock.mockResolvedValue(createSession());

  refreshMock.mockResolvedValue(
    createSession(ROTATED_TOKEN)
  );

  logoutMock.mockResolvedValue({
    revokedSessions: 1,
  });

  logoutAllMock.mockResolvedValue({
    revokedSessions: 3,
  });

  const now = Math.floor(Date.now() / 1000);

  verifyMock.mockReturnValue({
    userId: USER_ID,
    sessionId: SESSION_ID,
    tokenId: TOKEN_ID,
    issuedAt: now,
    expiresAt: now + 900,
  });

  sessionMock.mockResolvedValue({
    id: RECORD_ID,
    userId: USER_ID,
    familyId: SESSION_ID,
    expiresAt: new Date(Date.now() + 3600000),
    revokedAt: null,
    user: { ...user },
  });
});

describe("Authentication API", () => {
  describe("POST /login", () => {
    it("should return a successful login response", async () => {
      const response = await request(app)
        .post(`${BASE}/login`)
        .send(credentials);

      expect(response.status).toBe(200);

      expect(response.body).toEqual({
        success: true,
        message: "Login successful",
        data: {
          user: {
            ...user,
            emailVerifiedAt:
              user.emailVerifiedAt.toISOString(),
          },
          sessionId: SESSION_ID,
          accessToken: "test-access-token",
          tokenType: "Bearer",
          expiresIn: 900,
        },
      });

      expect(loginMock)
        .toHaveBeenCalledWith(credentials);
    });

    it("should issue an HttpOnly refresh cookie", async () => {
      const response = await request(app)
        .post(`${BASE}/login`)
        .send(credentials);

      const cookie = String(
        response.headers["set-cookie"]?.[0] ?? ""
      );

      expect(cookie).toContain(
        `${env.AUTH_COOKIE_NAME}=${REFRESH_TOKEN}`
      );

      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Strict");
      expect(cookie).toContain("Path=/api/v1/auth");
    });

    it("should not expose refresh tokens in JSON", async () => {
      const response = await request(app)
        .post(`${BASE}/login`)
        .send(credentials);

      expect(JSON.stringify(response.body))
        .not.toContain(REFRESH_TOKEN);

      expect(response.body.data.refreshToken)
        .toBeUndefined();

      expect(response.body.data.user.passwordHash)
        .toBeUndefined();
    });

    it("should disable authentication response caching", async () => {
      const response = await request(app)
        .post(`${BASE}/login`)
        .send(credentials);

      expect(response.headers["cache-control"])
        .toBe("no-store");

      expect(response.headers.pragma)
        .toBe("no-cache");
    });

    it("should reject unsupported content types", async () => {
      const response = await request(app)
        .post(`${BASE}/login`)
        .type("form")
        .send(credentials);

      expect(response.status).toBe(415);
      expect(response.body.error.code)
        .toBe("UNSUPPORTED_MEDIA_TYPE");

      expect(loginMock).not.toHaveBeenCalled();
    });

    it("should reject malformed JSON", async () => {
      const response = await request(app)
        .post(`${BASE}/login`)
        .set("Content-Type", "application/json")
        .send('{"email":');

      expect(response.status).toBe(400);
      expect(response.body.error.code)
        .toBe("INVALID_JSON");

      expect(response.headers["cache-control"])
        .toBe("no-store");

      expect(loginMock).not.toHaveBeenCalled();
    });

    it("should reject invalid login input", async () => {
      loginMock.mockRejectedValue(
        new AppError(
          "Invalid login input",
          400,
          "INVALID_LOGIN_INPUT"
        )
      );

      const response = await request(app)
        .post(`${BASE}/login`)
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error.code)
        .toBe("INVALID_LOGIN_INPUT");
    });

    it("should return safe invalid credentials errors", async () => {
      loginMock.mockRejectedValue(
        new AppError(
          "Invalid authentication credentials",
          401,
          "INVALID_AUTHENTICATION_CREDENTIALS"
        )
      );

      const response = await request(app)
        .post(`${BASE}/login`)
        .send(credentials);

      expect(response.status).toBe(401);

      expect(response.body.error.code)
        .toBe("INVALID_AUTHENTICATION_CREDENTIALS");

      expect(response.headers["set-cookie"])
        .toBeUndefined();
    });

    it("should reject untrusted request origins", async () => {
      const response = await request(app)
        .post(`${BASE}/login`)
        .set("Origin", "https://evil.example.com")
        .send(credentials);

      expect(response.status).toBe(403);
      expect(loginMock).not.toHaveBeenCalled();
    });

    it("should safely handle unexpected service failures", async () => {
      loginMock.mockRejectedValue(
        new Error("Sensitive internal details")
      );

      const response = await request(app)
        .post(`${BASE}/login`)
        .send(credentials);

      expect(response.status).toBe(500);

      expect(response.body.error.code)
        .toBe("INTERNAL_SERVER_ERROR");

      expect(JSON.stringify(response.body))
        .not.toContain("Sensitive internal details");
    });
  });

  describe("POST /refresh", () => {
    it("should rotate the refresh cookie", async () => {
      const response = await request(app)
        .post(`${BASE}/refresh`)
        .set(
          "Cookie",
          `${env.AUTH_COOKIE_NAME}=${REFRESH_TOKEN}`
        );

      expect(response.status).toBe(200);

      expect(refreshMock).toHaveBeenCalledWith({
        refreshToken: REFRESH_TOKEN,
      });

      expect(response.body.data.sessionId)
        .toBe(SESSION_ID);

      const cookie = String(
        response.headers["set-cookie"]?.[0] ?? ""
      );

      expect(cookie).toContain(
        `${env.AUTH_COOKIE_NAME}=${ROTATED_TOKEN}`
      );

      expect(JSON.stringify(response.body))
        .not.toContain(ROTATED_TOKEN);
    });

    it("should reject missing refresh cookies", async () => {
      const response = await request(app)
        .post(`${BASE}/refresh`);

      expect(response.status).toBe(401);

      expect(response.body.error.code)
        .toBe("INVALID_REFRESH_TOKEN");

      expect(refreshMock).not.toHaveBeenCalled();
    });

    it("should not accept refresh tokens from the request body", async () => {
      const response = await request(app)
        .post(`${BASE}/refresh`)
        .send({
          refreshToken: REFRESH_TOKEN,
        });

      expect(response.status).toBe(401);
      expect(refreshMock).not.toHaveBeenCalled();
    });

    it("should clear invalid refresh cookies", async () => {
      refreshMock.mockRejectedValue(
        new AppError(
          "Invalid refresh token",
          401,
          "INVALID_REFRESH_TOKEN"
        )
      );

      const response = await request(app)
        .post(`${BASE}/refresh`)
        .set(
          "Cookie",
          `${env.AUTH_COOKIE_NAME}=${REFRESH_TOKEN}`
        );

      expect(response.status).toBe(401);

      expect(
        String(response.headers["set-cookie"]?.[0])
      ).toContain(`${env.AUTH_COOKIE_NAME}=;`);
    });

    it("should preserve cookies on temporary database failures", async () => {
      refreshMock.mockRejectedValue(
        new AppError(
          "Database unavailable",
          503,
          "DATABASE_UNAVAILABLE"
        )
      );

      const response = await request(app)
        .post(`${BASE}/refresh`)
        .set(
          "Cookie",
          `${env.AUTH_COOKIE_NAME}=${REFRESH_TOKEN}`
        );

      expect(response.status).toBe(503);

      expect(response.headers["set-cookie"])
        .toBeUndefined();
    });

    it("should reject untrusted refresh origins", async () => {
      const response = await request(app)
        .post(`${BASE}/refresh`)
        .set("Origin", "https://evil.example.com");

      expect(response.status).toBe(403);
      expect(refreshMock).not.toHaveBeenCalled();
    });
  });

  describe("POST /logout", () => {
    it("should revoke the authenticated session", async () => {
      const response = await request(app)
        .post(`${BASE}/logout`)
        .set("Authorization", "Bearer test-token");

      expect(response.status).toBe(200);

      expect(logoutMock).toHaveBeenCalledWith({
        userId: USER_ID,
        sessionId: SESSION_ID,
      });

      expect(response.body.data.revokedSessions)
        .toBe(1);
    });

    it("should clear the refresh cookie", async () => {
      const response = await request(app)
        .post(`${BASE}/logout`)
        .set("Authorization", "Bearer test-token");

      expect(
        String(response.headers["set-cookie"]?.[0])
      ).toContain(`${env.AUTH_COOKIE_NAME}=;`);
    });

    it("should reject unauthenticated logout", async () => {
      const response = await request(app)
        .post(`${BASE}/logout`);

      expect(response.status).toBe(401);
      expect(logoutMock).not.toHaveBeenCalled();
    });

    it("should ignore forged identity fields", async () => {
      const response = await request(app)
        .post(`${BASE}/logout`)
        .set("Authorization", "Bearer test-token")
        .send({
          userId: TOKEN_ID,
          sessionId: RECORD_ID,
        });

      expect(response.status).toBe(200);

      expect(logoutMock).toHaveBeenCalledWith({
        userId: USER_ID,
        sessionId: SESSION_ID,
      });
    });

    it("should reject revoked authentication sessions", async () => {
      sessionMock.mockResolvedValue(null);

      const response = await request(app)
        .post(`${BASE}/logout`)
        .set("Authorization", "Bearer test-token");

      expect(response.status).toBe(401);
      expect(logoutMock).not.toHaveBeenCalled();
    });
  });

  describe("POST /logout-all", () => {
    it("should revoke all sessions of the authenticated user", async () => {
      const response = await request(app)
        .post(`${BASE}/logout-all`)
        .set("Authorization", "Bearer test-token");

      expect(response.status).toBe(200);

      expect(logoutAllMock).toHaveBeenCalledWith({
        userId: USER_ID,
      });

      expect(response.body.data.revokedSessions)
        .toBe(3);
    });

    it("should clear the refresh cookie", async () => {
      const response = await request(app)
        .post(`${BASE}/logout-all`)
        .set("Authorization", "Bearer test-token");

      expect(
        String(response.headers["set-cookie"]?.[0])
      ).toContain(`${env.AUTH_COOKIE_NAME}=;`);
    });

    it("should reject unauthenticated requests", async () => {
      const response = await request(app)
        .post(`${BASE}/logout-all`);

      expect(response.status).toBe(401);
      expect(logoutAllMock).not.toHaveBeenCalled();
    });

    it("should ignore forged user identifiers", async () => {
      const response = await request(app)
        .post(`${BASE}/logout-all`)
        .set("Authorization", "Bearer test-token")
        .send({
          userId: TOKEN_ID,
        });

      expect(response.status).toBe(200);

      expect(logoutAllMock).toHaveBeenCalledWith({
        userId: USER_ID,
      });
    });
  });
});