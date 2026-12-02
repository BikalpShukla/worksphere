import { describe, it, expect } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";

import { env } from "../src/config/env";

import {
  setRefreshTokenCookie,
  getRefreshTokenCookie,
  clearRefreshTokenCookie,
} from "../src/modules/auth/utils/auth-cookie.util";

const TOKEN = "a".repeat(64);

const EXPIRES_AT = new Date(
  "2099-01-01T00:00:00.000Z"
);

const app = express();

app.use(cookieParser());

app.get("/set", (_req, res) => {
  setRefreshTokenCookie(
    res,
    TOKEN,
    EXPIRES_AT
  );

  res.sendStatus(200);
});

app.get("/read", (req, res) => {
  res.json({
    token: getRefreshTokenCookie(req) ?? null,
  });
});

app.get("/clear", (_req, res) => {
  clearRefreshTokenCookie(res);
  res.sendStatus(200);
});

async function getCookieHeader(
  path = "/set"
): Promise<string> {
  const response = await request(app).get(path);

  expect(response.status).toBe(200);

  const cookies = response.headers["set-cookie"];

  expect(Array.isArray(cookies)).toBe(true);

  return String(cookies?.[0] ?? "");
}

describe("Authentication Cookie Security", () => {
  describe("Cookie creation", () => {
    it("should use the configured cookie name", async () => {
      const cookie = await getCookieHeader();

      expect(cookie).toContain(
        `${env.AUTH_COOKIE_NAME}=${TOKEN}`
      );
    });

    it("should set HttpOnly", async () => {
      const cookie = await getCookieHeader();

      expect(cookie).toContain("HttpOnly");
    });

    it("should use SameSite Strict", async () => {
      const cookie = await getCookieHeader();

      expect(cookie).toContain("SameSite=Strict");
    });

    it("should restrict the cookie path", async () => {
      const cookie = await getCookieHeader();

      expect(cookie).toContain(
        "Path=/api/v1/auth"
      );
    });

    it("should preserve the supplied expiration", async () => {
      const cookie = await getCookieHeader();

      expect(cookie).toContain(
        `Expires=${EXPIRES_AT.toUTCString()}`
      );
    });

    it("should not set a Domain attribute", async () => {
      const cookie = await getCookieHeader();

      expect(cookie).not.toMatch(/;\s*Domain=/i);
    });

    it("should support HTTP in the test environment", async () => {
      const cookie = await getCookieHeader();

      expect(cookie).not.toMatch(
        /;\s*Secure(?:;|$)/i
      );
    });
  });

  describe("Cookie extraction", () => {
    it("should extract the configured refresh cookie", async () => {
      const response = await request(app)
        .get("/read")
        .set(
          "Cookie",
          `${env.AUTH_COOKIE_NAME}=${TOKEN}`
        );

      expect(response.body.token).toBe(TOKEN);
    });

    it("should return no token when cookies are missing", async () => {
      const response = await request(app)
        .get("/read");

      expect(response.body.token).toBeNull();
    });

    it("should ignore unrelated cookies", async () => {
      const response = await request(app)
        .get("/read")
        .set("Cookie", "unrelated=value");

      expect(response.body.token).toBeNull();
    });

    it("should reject non-string JSON cookie values", async () => {
      const value = encodeURIComponent(
        'j:{"token":"invalid"}'
      );

      const response = await request(app)
        .get("/read")
        .set(
          "Cookie",
          `${env.AUTH_COOKIE_NAME}=${value}`
        );

      expect(response.body.token).toBeNull();
    });
  });

  describe("Cookie clearing", () => {
    it("should clear the configured cookie", async () => {
      const cookie = await getCookieHeader("/clear");

      expect(cookie).toContain(
        `${env.AUTH_COOKIE_NAME}=;`
      );
    });

    it("should preserve the original cookie path", async () => {
      const cookie = await getCookieHeader("/clear");

      expect(cookie).toContain(
        "Path=/api/v1/auth"
      );
    });

    it("should preserve cookie security attributes", async () => {
      const cookie = await getCookieHeader("/clear");

      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Strict");
    });

    it("should expire the cookie", async () => {
      const cookie = await getCookieHeader("/clear");

      expect(cookie).toContain(
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
      );
    });
  });
});