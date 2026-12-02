import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";

import { env } from "../src/config/env";

import {
  authRateLimiter,
} from "../src/modules/auth/middlewares/auth-rate-limit.middleware";

import {
  errorMiddleware,
} from "../src/middlewares/error.middleware";

const app = express();

app.post(
  "/login",
  authRateLimiter,
  (_req, res) => {
    res.status(200).json({
      success: true,
    });
  }
);

app.post(
  "/refresh",
  authRateLimiter,
  (_req, res) => {
    res.status(200).json({
      success: true,
    });
  }
);

app.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
  });
});

app.use(errorMiddleware);

describe("Authentication Rate Limiting", () => {
  it("should enforce the configured shared authentication request limit", async () => {
    for (
      let index = 0;
      index < env.AUTH_RATE_LIMIT_MAX;
      index++
    ) {
      const path =
        index % 2 === 0
          ? "/login"
          : "/refresh";

      const response = await request(app)
        .post(path);

      expect(response.status).toBe(200);

      expect(
        response.headers["ratelimit"]
      ).toBeDefined();

      expect(
        response.headers["ratelimit-policy"]
      ).toBeDefined();

      expect(
        response.headers["x-ratelimit-limit"]
      ).toBeUndefined();

      expect(
        response.headers["x-ratelimit-remaining"]
      ).toBeUndefined();
    }

    const blocked = await request(app)
      .post("/login");

    expect(blocked.status).toBe(429);

    expect(blocked.body).toEqual({
      success: false,
      error: {
        code: "AUTH_RATE_LIMIT_EXCEEDED",
        message:
          "Too many authentication requests. Please try again later.",
      },
    });

    expect(
      blocked.headers["retry-after"]
    ).toBeDefined();

    const refreshBlocked = await request(app)
      .post("/refresh");

    expect(refreshBlocked.status).toBe(429);

    const health = await request(app)
      .get("/health");

    expect(health.status).toBe(200);
  });
});