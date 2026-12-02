import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import request from "supertest";

import app from "../../src/app";

import { env } from "../../src/config/env";

import {
  connectTestDatabase,
  disconnectTestDatabase,
  prisma,
} from "./helpers/database.helper";

import {
  withCommittedAuthUserFixture,
} from "./helpers/auth-service-fixtures.helper";

import {
  hashRefreshToken,
} from "../../src/modules/auth/utils/refresh-token.util";

const BASE_URL = "/api/v1/auth";

type LoginCredentials = {
  email: string;
  password: string;
};

function getRefreshCookie(response: {
  headers: Record<string, unknown>;
}): string {
  const cookies = response.headers["set-cookie"];

  if (!Array.isArray(cookies)) {
    throw new Error("Refresh cookie was not returned");
  }

  const cookie = cookies.find(
    (value: unknown) =>
      typeof value === "string" &&
      value.startsWith(`${env.AUTH_COOKIE_NAME}=`)
  );

  if (typeof cookie !== "string") {
    throw new Error("Authentication cookie was not found");
  }

  const pair = cookie.split(";")[0];

  if (!pair) {
    throw new Error("Invalid authentication cookie");
  }

  return pair;
}

function getRawRefreshToken(cookie: string): string {
  return cookie.slice(cookie.indexOf("=") + 1);
}

let clientSequence = 1;

function createClient() {
  const sequence = clientSequence++;

  const ip = `127.0.1.${sequence}`;

  // Test-only application setting.
  app.set("trust proxy", "loopback");

  return {
    login(credentials: LoginCredentials) {
      return request(app)
        .post(`${BASE_URL}/login`)
        .set("X-Forwarded-For", ip)
        .set("Origin", env.CORS_ORIGIN)
        .send(credentials);
    },

    refresh(cookie?: string) {
      const req = request(app)
        .post(`${BASE_URL}/refresh`)
        .set("X-Forwarded-For", ip)
        .set("Origin", env.CORS_ORIGIN);

      if (cookie) {
        req.set("Cookie", cookie);
      }

      return req;
    },

    logout(accessToken: string, cookie?: string) {
      const req = request(app)
        .post(`${BASE_URL}/logout`)
        .set("X-Forwarded-For", ip)
        .set("Origin", env.CORS_ORIGIN)
        .set("Authorization", `Bearer ${accessToken}`);

      if (cookie) {
        req.set("Cookie", cookie);
      }

      return req;
    },

    logoutAll(accessToken: string) {
      return request(app)
        .post(`${BASE_URL}/logout-all`)
        .set("X-Forwarded-For", ip)
        .set("Origin", env.CORS_ORIGIN)
        .set("Authorization", `Bearer ${accessToken}`);
    },
  };
}

describe("Authentication Lifecycle API Integration", () => {
  const originalTrustProxy = app.get("trust proxy");

  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    app.set("trust proxy", originalTrustProxy);

    await disconnectTestDatabase();
  });

  // ==========================================
  // 1. Login
  // ==========================================

  it("should authenticate valid database credentials", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const response = await client.login({
        email: fixture.user.email,
        password: fixture.password,
      });

      expect(response.status).toBe(200);

      expect(response.body.success).toBe(true);

      expect(response.body.data.user.id)
        .toBe(fixture.user.id);

      expect(response.body.data.accessToken)
        .toEqual(expect.any(String));

      expect(response.body.data.tokenType)
        .toBe("Bearer");

      expect(response.body.data.sessionId)
        .toEqual(expect.any(String));

      expect(response.headers["cache-control"])
        .toBe("no-store");

      expect(response.body.data)
        .not.toHaveProperty("refreshToken");

      expect(response.body.data.user)
        .not.toHaveProperty("passwordHash");

      expect(getRefreshCookie(response))
        .toContain(`${env.AUTH_COOKIE_NAME}=`);
    });
  });

  it("should persist only the hashed refresh token", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const response = await client.login({
        email: fixture.user.email,
        password: fixture.password,
      });

      expect(response.status).toBe(200);

      const rawToken = getRawRefreshToken(
        getRefreshCookie(response)
      );

      const stored = await prisma.refreshToken.findUnique({
        where: {
          tokenHash: hashRefreshToken(rawToken),
        },
      });

      expect(stored).not.toBeNull();

      expect(stored?.userId)
        .toBe(fixture.user.id);

      expect(stored?.familyId)
        .toBe(response.body.data.sessionId);

      expect(stored?.tokenHash)
        .not.toBe(rawToken);

      expect(stored?.revokedAt).toBeNull();
    });
  });

  it("should reject incorrect passwords without creating sessions", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const response = await client.login({
        email: fixture.user.email,
        password: "Incorrect-password@123",
      });

      expect(response.status).toBe(401);

      expect(response.body.error.code)
        .toBe("INVALID_AUTHENTICATION_CREDENTIALS");

      const count = await prisma.refreshToken.count({
        where: {
          userId: fixture.user.id,
        },
      });

      expect(count).toBe(0);
    });
  });

  it("should reject inactive database users", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      await prisma.user.update({
        where: {
          id: fixture.user.id,
        },
        data: {
          isActive: false,
        },
      });

      const response = await createClient().login({
        email: fixture.user.email,
        password: fixture.password,
      });

      expect(response.status).toBe(401);

      expect(response.body.error.code)
        .toBe("INVALID_AUTHENTICATION_CREDENTIALS");
    });
  });

  // ==========================================
  // 2. Refresh token rotation
  // ==========================================

  it("should rotate refresh tokens and preserve session identity", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const login = await client.login({
        email: fixture.user.email,
        password: fixture.password,
      });

      expect(login.status).toBe(200);

      const oldCookie = getRefreshCookie(login);

      const refresh = await client.refresh(oldCookie);

      expect(refresh.status).toBe(200);

      expect(refresh.body.data.sessionId)
        .toBe(login.body.data.sessionId);

      const newCookie = getRefreshCookie(refresh);

      expect(newCookie).not.toBe(oldCookie);

      expect(refresh.body.data.accessToken)
        .not.toBe(login.body.data.accessToken);

      const oldToken = await prisma.refreshToken.findUnique({
        where: {
          tokenHash: hashRefreshToken(
            getRawRefreshToken(oldCookie)
          ),
        },
      });

      const newToken = await prisma.refreshToken.findUnique({
        where: {
          tokenHash: hashRefreshToken(
            getRawRefreshToken(newCookie)
          ),
        },
      });

      expect(oldToken?.revokedAt).not.toBeNull();

      expect(oldToken?.revocationReason)
        .toBe("ROTATED");

      expect(oldToken?.replacedByTokenId)
        .toBe(newToken?.id);

      expect(newToken?.revokedAt).toBeNull();

      expect(newToken?.expiresAt.getTime())
        .toBe(oldToken?.expiresAt.getTime());
    });
  });

  it("should revoke the token family after refresh token reuse", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const login = await client.login({
        email: fixture.user.email,
        password: fixture.password,
      });

      expect(login.status).toBe(200);

      const oldCookie = getRefreshCookie(login);

      const refresh = await client.refresh(oldCookie);

      expect(refresh.status).toBe(200);

      const newCookie = getRefreshCookie(refresh);

      const reuse = await client.refresh(oldCookie);

      expect(reuse.status).toBe(401);

      expect(reuse.body.error.code)
        .toBe("INVALID_REFRESH_TOKEN");

      const replacement = await client.refresh(newCookie);

      expect(replacement.status).toBe(401);

      const activeCount = await prisma.refreshToken.count({
        where: {
          userId: fixture.user.id,
          familyId: login.body.data.sessionId,
          revokedAt: null,
        },
      });

      expect(activeCount).toBe(0);
    });
  });

  it("should reject refresh requests without cookies", async () => {
    const response = await createClient().refresh();

    expect(response.status).toBe(401);

    expect(response.body.error.code)
      .toBe("INVALID_REFRESH_TOKEN");
  });

  it("should reject malformed refresh cookies", async () => {
    const response = await createClient().refresh(
      `${env.AUTH_COOKIE_NAME}=invalid-token`
    );

    expect(response.status).toBe(401);

    expect(response.body.error.code)
      .toBe("INVALID_REFRESH_TOKEN");
  });

  // ==========================================
  // 3. Logout
  // ==========================================

  it("should revoke the current authentication session", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const login = await client.login({
        email: fixture.user.email,
        password: fixture.password,
      });

      expect(login.status).toBe(200);

      const cookie = getRefreshCookie(login);

      const logout = await client.logout(
        login.body.data.accessToken,
        cookie
      );

      expect(logout.status).toBe(200);

      expect(logout.body.data.revokedSessions)
        .toBe(1);

      const refresh = await client.refresh(cookie);

      expect(refresh.status).toBe(401);

      const token = await prisma.refreshToken.findUnique({
        where: {
          tokenHash: hashRefreshToken(
            getRawRefreshToken(cookie)
          ),
        },
      });

      expect(token?.revocationReason)
        .toBe("LOGOUT");

      expect(token?.revokedAt).not.toBeNull();
    });
  });

  it("should reject access tokens after session revocation", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const login = await client.login({
        email: fixture.user.email,
        password: fixture.password,
      });

      expect(login.status).toBe(200);

      const token = login.body.data.accessToken;

      expect(
        (await client.logout(
          token,
          getRefreshCookie(login)
        )).status
      ).toBe(200);

      const response = await client.logout(token);

      expect(response.status).toBe(401);

      expect(response.body.error.code)
        .toBe("INVALID_AUTHENTICATION_SESSION");
    });
  });

  it("should preserve other sessions during single-session logout", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const credentials = {
        email: fixture.user.email,
        password: fixture.password,
      };

      const first = await client.login(credentials);
      const second = await client.login(credentials);

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);

      expect(first.body.data.sessionId)
        .not.toBe(second.body.data.sessionId);

      const logout = await client.logout(
        first.body.data.accessToken,
        getRefreshCookie(first)
      );

      expect(logout.status).toBe(200);

      const firstRefresh = await client.refresh(
        getRefreshCookie(first)
      );

      expect(firstRefresh.status).toBe(401);

      const secondRefresh = await client.refresh(
        getRefreshCookie(second)
      );

      expect(secondRefresh.status).toBe(200);
    });
  });

  // ==========================================
  // 4. Logout all sessions
  // ==========================================

  it("should revoke every session belonging to the user", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const credentials = {
        email: fixture.user.email,
        password: fixture.password,
      };

      const first = await client.login(credentials);
      const second = await client.login(credentials);

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);

      const logout = await client.logoutAll(
        first.body.data.accessToken
      );

      expect(logout.status).toBe(200);

      expect(logout.body.data.revokedSessions)
        .toBe(2);

      const activeCount = await prisma.refreshToken.count({
        where: {
          userId: fixture.user.id,
          revokedAt: null,
        },
      });

      expect(activeCount).toBe(0);

      expect(
        (await client.refresh(
          getRefreshCookie(first)
        )).status
      ).toBe(401);

      expect(
        (await client.refresh(
          getRefreshCookie(second)
        )).status
      ).toBe(401);
    });
  });

  it("should not revoke sessions belonging to other users", async () => {
    await withCommittedAuthUserFixture(async (first) => {
      await withCommittedAuthUserFixture(async (second) => {
        const client = createClient();

        const firstLogin = await client.login({
          email: first.user.email,
          password: first.password,
        });

        const secondLogin = await client.login({
          email: second.user.email,
          password: second.password,
        });

        expect(firstLogin.status).toBe(200);
        expect(secondLogin.status).toBe(200);

        const logout = await client.logoutAll(
          firstLogin.body.data.accessToken
        );

        expect(logout.status).toBe(200);

        const response = await client.refresh(
          getRefreshCookie(secondLogin)
        );

        expect(response.status).toBe(200);
      });
    });
  });

  // ==========================================
  // 5. Authentication security
  // ==========================================

  it("should reject protected requests without authentication", async () => {
    const response = await request(app)
      .post(`${BASE_URL}/logout`);

    expect(response.status).toBe(401);

    expect(response.body.error.code)
      .toBe("AUTHENTICATION_REQUIRED");
  });

  it("should reject authentication from untrusted origins", async () => {
    const response = await request(app)
      .post(`${BASE_URL}/login`)
      .set("Origin", "https://untrusted.example")
      .send({
        email: "test@worksphere.example",
        password: "Test-password@123",
      });

    expect(response.status).toBe(403);

    expect(response.body.error.code)
      .toBe("AUTH_ORIGIN_NOT_ALLOWED");
  });

  it("should reject existing sessions after user deactivation", async () => {
    await withCommittedAuthUserFixture(async (fixture) => {
      const client = createClient();

      const login = await client.login({
        email: fixture.user.email,
        password: fixture.password,
      });

      expect(login.status).toBe(200);

      await prisma.user.update({
        where: {
          id: fixture.user.id,
        },
        data: {
          isActive: false,
        },
      });

      const response = await client.logout(
        login.body.data.accessToken
      );

      expect(response.status).toBe(401);

      expect(response.body.error.code)
        .toBe("INVALID_AUTHENTICATION_SESSION");

      const refresh = await client.refresh(
        getRefreshCookie(login)
      );

      expect(refresh.status).toBe(401);
    });
  });
});