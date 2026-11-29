import { describe, it, expect } from "vitest";
import request from "supertest";

import app from "../src/app";
import { env } from "../src/config/env";

describe("WorkSphere Security and CORS Tests", () => {
  describe("Security Headers", () => {
    it("should not expose Express framework information", async () => {
      const response = await request(app).get(
        "/api/v1/health"
      );

      expect(response.status).toBe(200);

      expect(
        response.headers["x-powered-by"]
      ).toBeUndefined();
    });

    it("should prevent MIME type sniffing", async () => {
      const response = await request(app).get(
        "/api/v1/health"
      );

      expect(
        response.headers["x-content-type-options"]
      ).toBe("nosniff");
    });

    it("should provide clickjacking protection", async () => {
      const response = await request(app).get(
        "/api/v1/health"
      );

      expect(
        response.headers["x-frame-options"]
      ).toBe("SAMEORIGIN");
    });

    it("should provide a Content Security Policy", async () => {
      const response = await request(app).get(
        "/api/v1/health"
      );

      expect(
        response.headers["content-security-policy"]
      ).toBeDefined();
    });

    it("should provide a referrer policy", async () => {
      const response = await request(app).get(
        "/api/v1/health"
      );

      expect(
        response.headers["referrer-policy"]
      ).toBe("no-referrer");
    });
  });

  describe("CORS Configuration", () => {
    it("should allow the configured frontend origin", async () => {
      const response = await request(app)
        .get("/api/v1/health")
        .set("Origin", env.CORS_ORIGIN);

      expect(response.status).toBe(200);

      expect(
        response.headers["access-control-allow-origin"]
      ).toBe(env.CORS_ORIGIN);
    });

    it("should support credentialed requests", async () => {
      const response = await request(app)
        .get("/api/v1/health")
        .set("Origin", env.CORS_ORIGIN);

      expect(
        response.headers["access-control-allow-credentials"]
      ).toBe("true");
    });

    it("should not authorize an untrusted origin through CORS", async () => {
      const untrustedOrigin = "https://untrusted.example.com";

      const response = await request(app)
        .get("/api/v1/health")
        .set("Origin", untrustedOrigin);

      expect(
        response.headers["access-control-allow-origin"]
      ).not.toBe(untrustedOrigin);

      expect(
        response.headers["access-control-allow-origin"]
      ).not.toBe("*");
    });

    it("should handle CORS preflight requests", async () => {
      const response = await request(app)
        .options("/api/v1/health")
        .set("Origin", env.CORS_ORIGIN)
        .set("Access-Control-Request-Method", "GET")
        .set(
          "Access-Control-Request-Headers",
          "Content-Type, Authorization"
        );

      expect(response.status).toBe(204);

      expect(
        response.headers["access-control-allow-origin"]
      ).toBe(env.CORS_ORIGIN);

      expect(
        response.headers["access-control-allow-methods"]
      ).toContain("GET");

      expect(
        response.headers["access-control-allow-headers"]
      ).toMatch(/authorization/i);
    });
  });
});