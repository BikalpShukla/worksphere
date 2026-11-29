import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import { z } from "zod";

import { validate } from "../src/middlewares/validate.middleware";

const bodySchema = z.object({
  name: z.string().trim().min(1),
  email: z.email(),
});

const paramsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const querySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

const testApp = express();

testApp.use(express.json());

testApp.post(
  "/body",
  validate({ body: bodySchema }),
  (_req, res) => {
    res.status(200).json({
      success: true,
      data: res.locals.validated.body,
    });
  }
);

testApp.get(
  "/params/:id",
  validate({ params: paramsSchema }),
  (_req, res) => {
    res.status(200).json({
      success: true,
      data: res.locals.validated.params,
    });
  }
);

testApp.get(
  "/query",
  validate({ query: querySchema }),
  (_req, res) => {
    res.status(200).json({
      success: true,
      data: res.locals.validated.query,
    });
  }
);

testApp.post(
  "/combined/:id",
  validate({
    body: bodySchema,
    params: paramsSchema,
    query: querySchema,
  }),
  (_req, res) => {
    res.status(200).json({
      success: true,
      data: res.locals.validated,
    });
  }
);

describe("WorkSphere Request Validation Tests", () => {
  describe("Request Body Validation", () => {
    it("should accept a valid request body", async () => {
      const response = await request(testApp)
        .post("/body")
        .send({
          name: "Test User",
          email: "test@example.com",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      expect(response.body.data).toEqual({
        name: "Test User",
        email: "test@example.com",
      });
    });

    it("should reject missing required fields", async () => {
      const response = await request(testApp)
        .post("/body")
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe(
        "VALIDATION_ERROR"
      );

      expect(response.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "body.name",
          }),
          expect.objectContaining({
            field: "body.email",
          }),
        ])
      );
    });

    it("should reject an invalid email", async () => {
      const response = await request(testApp)
        .post("/body")
        .send({
          name: "Test User",
          email: "invalid-email",
        });

      expect(response.status).toBe(400);

      expect(response.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "body.email",
          }),
        ])
      );
    });

    it("should return transformed body values", async () => {
      const response = await request(testApp)
        .post("/body")
        .send({
          name: "  Test User  ",
          email: "test@example.com",
        });

      expect(response.status).toBe(200);
      expect(response.body.data.name).toBe("Test User");
    });
  });

  describe("Route Parameter Validation", () => {
    it("should accept and transform a valid ID", async () => {
      const response = await request(testApp).get(
        "/params/25"
      );

      expect(response.status).toBe(200);
      expect(response.body.data.id).toBe(25);
    });

    it("should reject a non-numeric ID", async () => {
      const response = await request(testApp).get(
        "/params/abc"
      );

      expect(response.status).toBe(400);

      expect(response.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "params.id",
          }),
        ])
      );
    });

    it("should reject a negative ID", async () => {
      const response = await request(testApp).get(
        "/params/-5"
      );

      expect(response.status).toBe(400);
    });
  });

  describe("Query Parameter Validation", () => {
    it("should accept valid pagination parameters", async () => {
      const response = await request(testApp).get(
        "/query?page=2&limit=20"
      );

      expect(response.status).toBe(200);

      expect(response.body.data).toEqual({
        page: 2,
        limit: 20,
      });
    });

    it("should apply default pagination values", async () => {
      const response = await request(testApp).get(
        "/query"
      );

      expect(response.status).toBe(200);

      expect(response.body.data).toEqual({
        page: 1,
        limit: 10,
      });
    });

    it("should reject an excessive pagination limit", async () => {
      const response = await request(testApp).get(
        "/query?limit=101"
      );

      expect(response.status).toBe(400);

      expect(response.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "query.limit",
          }),
        ])
      );
    });

    it("should reject an invalid page number", async () => {
      const response = await request(testApp).get(
        "/query?page=0"
      );

      expect(response.status).toBe(400);
    });
  });

  describe("Combined Request Validation", () => {
    it("should validate body, params and query together", async () => {
      const response = await request(testApp)
        .post("/combined/10?page=2&limit=5")
        .send({
          name: "Test User",
          email: "test@example.com",
        });

      expect(response.status).toBe(200);

      expect(response.body.data).toEqual({
        body: {
          name: "Test User",
          email: "test@example.com",
        },
        params: {
          id: 10,
        },
        query: {
          page: 2,
          limit: 5,
        },
      });
    });

    it("should collect errors from multiple request sources", async () => {
      const response = await request(testApp)
        .post("/combined/abc?page=0")
        .send({
          name: "",
          email: "invalid-email",
        });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe(
        "VALIDATION_ERROR"
      );

      expect(response.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "body.name",
          }),
          expect.objectContaining({
            field: "body.email",
          }),
          expect.objectContaining({
            field: "params.id",
          }),
          expect.objectContaining({
            field: "query.page",
          }),
        ])
      );
    });
  });
});