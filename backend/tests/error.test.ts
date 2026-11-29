import { describe, it, expect, vi } from "vitest";
import express from "express";
import request from "supertest";

import app from "../src/app";
import { AppError } from "../src/errors/AppError";
import { errorMiddleware } from "../src/middlewares/error.middleware";

describe("WorkSphere Error Handling Tests", () => {
  describe("AppError", () => {
    it("should create a custom application error", () => {
      const error = new AppError(
        "Resource not found",
        404,
        "RESOURCE_NOT_FOUND"
      );

      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe("AppError");
      expect(error.message).toBe("Resource not found");
      expect(error.statusCode).toBe(404);
      expect(error.code).toBe("RESOURCE_NOT_FOUND");
    });

    it("should use default error values", () => {
      const error = new AppError("Unexpected error");

      expect(error.statusCode).toBe(500);
      expect(error.code).toBe("INTERNAL_SERVER_ERROR");
    });
  });

  describe("404 Not Found", () => {
    it("should return 404 for an unknown route", async () => {
      const response = await request(app).get(
        "/api/v1/unknown"
      );

      expect(response.status).toBe(404);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: "ROUTE_NOT_FOUND",
          message: "Route GET /api/v1/unknown not found",
        },
      });
    });

    it("should return a JSON error response", async () => {
      const response = await request(app).get(
        "/api/v1/unknown"
      );

      expect(response.headers["content-type"]).toMatch(
        /application\/json/
      );
    });
  });

  describe("400 Invalid JSON", () => {
    it("should reject malformed JSON", async () => {
      const response = await request(app)
        .post("/api/v1/health")
        .set("Content-Type", "application/json")
        .send("{invalid}");

      expect(response.status).toBe(400);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: "INVALID_JSON",
          message: "Invalid JSON request body",
        },
      });
    });
  });

  describe("413 Payload Too Large", () => {
    it("should reject oversized request bodies", async () => {
      const response = await request(app)
        .post("/api/v1/health")
        .send({
          data: "a".repeat(1024 * 1024 + 1),
        });

      expect(response.status).toBe(413);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: "PAYLOAD_TOO_LARGE",
          message: "Request body is too large",
        },
      });
    });
  });

  describe("500 Internal Server Error", () => {
    it("should hide internal error details", async () => {
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      const testApp = express();

      testApp.get("/error", () => {
        throw new Error("Sensitive internal error");
      });

      testApp.use(errorMiddleware);

      try {
        const response = await request(testApp).get(
          "/error"
        );

        expect(response.status).toBe(500);

        expect(response.body).toEqual({
          success: false,
          error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "An unexpected error occurred",
          },
        });

        expect(response.body).not.toHaveProperty("stack");

        expect(JSON.stringify(response.body)).not.toContain(
          "Sensitive internal error"
        );

        expect(consoleSpy).toHaveBeenCalled();
      } finally {
        consoleSpy.mockRestore();
      }
    });
  });
});