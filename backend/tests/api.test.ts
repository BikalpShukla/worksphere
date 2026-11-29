
import { describe, it, expect } from "vitest";
import request from "supertest";

import app from "../src/app";
import { env } from "../src/config/env";

describe("WorkSphere API Integration Tests", () => {
  describe("GET /api/v1", () => {
    it("should return the API welcome response", async () => {
      const response = await request(app).get("/api/v1");

      expect(response.status).toBe(200);

      expect(response.body).toEqual({
        success: true,
        message: "Welcome to WorkSphere API",
        version: "v1",
      });
    });

    it("should return a JSON response", async () => {
      const response = await request(app).get("/api/v1");

      expect(response.headers["content-type"]).toMatch(
        /application\/json/
      );
    });
  });

  describe("GET /api/v1/health", () => {
    it("should return a healthy service status", async () => {
      const response = await request(app).get(
        "/api/v1/health"
      );

      expect(response.status).toBe(200);

      expect(response.body.success).toBe(true);
      expect(response.body.status).toBe("healthy");
      expect(response.body.service).toBe(
        "worksphere-backend"
      );
    });

    it("should return the configured test environment", async () => {
      const response = await request(app).get(
        "/api/v1/health"
      );

      expect(response.status).toBe(200);

      expect(env.NODE_ENV).toBe("test");

      expect(response.body.environment).toBe("test");
    });

    it("should return a valid ISO timestamp", async () => {
      const response = await request(app).get(
        "/api/v1/health"
      );

      const timestamp = response.body.timestamp;

      expect(typeof timestamp).toBe("string");

      expect(
        new Date(timestamp).toISOString()
      ).toBe(timestamp);
    });

    it("should return a non-negative integer uptime", async () => {
      const response = await request(app).get(
        "/api/v1/health"
      );

      expect(typeof response.body.uptime).toBe("number");

      expect(
        Number.isInteger(response.body.uptime)
      ).toBe(true);

      expect(response.body.uptime).toBeGreaterThanOrEqual(
        0
      );
    });
  });
});
