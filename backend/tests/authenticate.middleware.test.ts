import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import express from "express";
import request from "supertest";

import { AppError } from "../src/errors/AppError";

import {
  authenticate,
  extractBearerToken,
  requireAuthContext,
} from "../src/modules/auth/middlewares/authenticate.middleware";

import {
  verifyAccessToken,
} from "../src/modules/auth/utils/jwt.util";

import {
  findActiveSession,
} from "../src/modules/auth/repositories/refresh-token.repository";

import {
  errorMiddleware,
} from "../src/middlewares/error.middleware";

vi.mock("../src/modules/auth/utils/jwt.util", () => ({
  verifyAccessToken: vi.fn(),
}));

vi.mock(
  "../src/modules/auth/repositories/refresh-token.repository",
  () => ({
    findActiveSession: vi.fn(),
  })
);

const verifyMock = vi.mocked(verifyAccessToken);
const sessionMock = vi.mocked(findActiveSession);

const USER_ID = "11111111-1111-4111-8111-111111111111";
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const TOKEN_ID = "33333333-3333-4333-8333-333333333333";
const RECORD_ID = "44444444-4444-4444-8444-444444444444";

const user = {
  id: USER_ID,
  name: "Test User",
  email: "test@worksphere.example",
  isPlatformAdmin: false,
  isActive: true,
  emailVerifiedAt: new Date(),
};

function createIdentity() {
  const now = Math.floor(Date.now() / 1000);

  return {
    userId: USER_ID,
    sessionId: SESSION_ID,
    tokenId: TOKEN_ID,
    issuedAt: now,
    expiresAt: now + 900,
  };
}

function createSession() {
  return {
    id: RECORD_ID,
    userId: USER_ID,
    familyId: SESSION_ID,
    expiresAt: new Date(Date.now() + 3600000),
    revokedAt: null,
    user: { ...user },
  };
}

const app = express();

app.get("/protected", authenticate, (req, res) => {
  const auth = requireAuthContext(req);

  res.status(200).json({
    success: true,
    userId: auth.userId,
    sessionId: auth.sessionId,
  });
});

app.get("/missing-context", (req, res) => {
  res.json(requireAuthContext(req));
});

app.use(errorMiddleware);

function protectedRequest() {
  return request(app)
    .get("/protected")
    .set("Authorization", "Bearer test-token");
}

beforeEach(() => {
  vi.resetAllMocks();

  verifyMock.mockReturnValue(createIdentity());
  sessionMock.mockResolvedValue(createSession());
});

describe("Authentication Middleware", () => {
  describe("Bearer token extraction", () => {
    it("should extract a valid Bearer token", () => {
      expect(
        extractBearerToken("Bearer test-token")
      ).toBe("test-token");
    });

    it("should accept case-insensitive Bearer scheme", () => {
      expect(
        extractBearerToken("bearer test-token")
      ).toBe("test-token");
    });

    it.each([
      undefined,
      "",
      "Bearer",
      "Bearer ",
      "Basic test-token",
      "Bearer token another",
      "Bearer token,another",
      "Bearer  token",
      `Bearer ${"a".repeat(4097)}`,
    ])("should reject invalid authorization: %s", (header) => {
      expect(() => extractBearerToken(header))
        .toThrow(AppError);
    });

    it("should accept the maximum token length", () => {
      const token = "a".repeat(4096);

      expect(
        extractBearerToken(`Bearer ${token}`)
      ).toBe(token);
    });
  });

  describe("Request authentication", () => {
    it("should authenticate a valid active session", async () => {
      const response = await protectedRequest();

      expect(response.status).toBe(200);

      expect(response.body).toEqual({
        success: true,
        userId: USER_ID,
        sessionId: SESSION_ID,
      });

      expect(verifyMock)
        .toHaveBeenCalledWith("test-token");

      expect(sessionMock).toHaveBeenCalledWith({
        userId: USER_ID,
        familyId: SESSION_ID,
        currentTime: expect.any(Date),
      });
    });

    it("should reject missing authorization", async () => {
      const response = await request(app)
        .get("/protected");

      expect(response.status).toBe(401);

      expect(response.body.error.code)
        .toBe("AUTHENTICATION_REQUIRED");

      expect(verifyMock).not.toHaveBeenCalled();
      expect(sessionMock).not.toHaveBeenCalled();
    });

    it("should reject invalid access tokens", async () => {
      verifyMock.mockImplementation(() => {
        throw new AppError(
          "Invalid access token",
          401,
          "INVALID_ACCESS_TOKEN"
        );
      });

      const response = await protectedRequest();

      expect(response.status).toBe(401);
      expect(response.body.error.code)
        .toBe("INVALID_ACCESS_TOKEN");

      expect(sessionMock).not.toHaveBeenCalled();
    });

    it("should reject expired JWT tokens", async () => {
      verifyMock.mockImplementation(() => {
        throw new AppError(
          "Access token has expired",
          401,
          "ACCESS_TOKEN_EXPIRED"
        );
      });

      const response = await protectedRequest();

      expect(response.status).toBe(401);
      expect(response.body.error.code)
        .toBe("ACCESS_TOKEN_EXPIRED");
    });

    it("should reject missing sessions", async () => {
      sessionMock.mockResolvedValue(null);

      const response = await protectedRequest();

      expect(response.status).toBe(401);
      expect(response.body.error.code)
        .toBe("INVALID_AUTHENTICATION_SESSION");
    });

    it("should reject mismatched session owners", async () => {
      sessionMock.mockResolvedValue({
        ...createSession(),
        userId: TOKEN_ID,
      });

      expect(
        (await protectedRequest()).status
      ).toBe(401);
    });

    it("should reject mismatched session families", async () => {
      sessionMock.mockResolvedValue({
        ...createSession(),
        familyId: TOKEN_ID,
      });

      expect(
        (await protectedRequest()).status
      ).toBe(401);
    });

    it("should reject mismatched user identities", async () => {
      sessionMock.mockResolvedValue({
        ...createSession(),
        user: {
          ...user,
          id: TOKEN_ID,
        },
      });

      expect(
        (await protectedRequest()).status
      ).toBe(401);
    });

    it("should reject inactive users", async () => {
      sessionMock.mockResolvedValue({
        ...createSession(),
        user: {
          ...user,
          isActive: false,
        },
      });

      expect(
        (await protectedRequest()).status
      ).toBe(401);
    });

    it("should reject revoked sessions", async () => {
      sessionMock.mockResolvedValue({
        ...createSession(),
        revokedAt: new Date(),
      });

      expect(
        (await protectedRequest()).status
      ).toBe(401);
    });

    it("should reject expired sessions", async () => {
      sessionMock.mockResolvedValue({
        ...createSession(),
        expiresAt: new Date(Date.now() - 1000),
      });

      expect(
        (await protectedRequest()).status
      ).toBe(401);
    });

    it("should recheck access token expiration after session lookup", async () => {
      verifyMock.mockReturnValue({
        ...createIdentity(),
        expiresAt: Math.floor(Date.now() / 1000),
      });

      const response = await protectedRequest();

      expect(response.status).toBe(401);
      expect(response.body.error.code)
        .toBe("ACCESS_TOKEN_EXPIRED");
    });

    it("should safely handle repository failures", async () => {
      sessionMock.mockRejectedValue(
        new Error("Sensitive database details")
      );

      const response = await protectedRequest();

      expect(response.status).toBe(500);

      expect(response.body.error.code)
        .toBe("INTERNAL_SERVER_ERROR");

      expect(JSON.stringify(response.body))
        .not.toContain("Sensitive database details");
    });

    it("should reject missing authentication context", async () => {
      const response = await request(app)
        .get("/missing-context");

      expect(response.status).toBe(401);
      expect(response.body.error.code)
        .toBe("AUTHENTICATION_REQUIRED");
    });
  });
});