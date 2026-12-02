import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";

import { env } from "../src/config/env";

import {
  authOriginMiddleware,
} from "../src/modules/auth/middlewares/auth-origin.middleware";

import {
  errorMiddleware,
} from "../src/middlewares/error.middleware";

const app = express();

app.post(
  "/auth",
  authOriginMiddleware,
  (_req, res) => {
    res.status(200).json({
      success: true,
    });
  }
);

app.use(errorMiddleware);

describe("Authentication Origin Validation", () => {
  it("should allow the configured frontend origin", async () => {
    const response = await request(app)
      .post("/auth")
      .set("Origin", env.CORS_ORIGIN);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it("should allow requests without an Origin header", async () => {
    const response = await request(app)
      .post("/auth");

    expect(response.status).toBe(200);
  });

  it.each([
    "https://malicious.example.com",
    "null",
    "http://localhost:4000",
    "https://localhost:3000",
    "http://localhost:3000/",
    "http://localhost:3000.evil.example.com",
    "http://127.0.0.1:3000",
    "http://localhost:3000, https://evil.example.com",
  ])(
    "should reject untrusted origin: %s",
    async (origin) => {
      const response = await request(app)
        .post("/auth")
        .set("Origin", origin);

      expect(response.status).toBe(403);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: "AUTH_ORIGIN_NOT_ALLOWED",
          message: "Request origin is not allowed",
        },
      });
    }
  );

  it("should not expose internal error details", async () => {
    const response = await request(app)
      .post("/auth")
      .set("Origin", "https://evil.example.com");

    expect(response.body.stack).toBeUndefined();
    expect(response.body.error.stack).toBeUndefined();
  });
});