
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

import express from "express";
import request from "supertest";

import { Prisma } from "../src/generated/prisma/client";
import { AppError } from "../src/errors/AppError";

import {
  mapDatabaseError,
} from "../src/errors/database-error.mapper";

import {
  errorMiddleware,
} from "../src/middlewares/error.middleware";

const sensitiveMessage =
  "Sensitive database credentials and internal SQL details";

function createPrismaError(
  code: string
): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(
    sensitiveMessage,
    {
      code,
      clientVersion: "7.10.1",
      meta: {
        internalDetails: sensitiveMessage,
      },
    }
  );
}

const errorCases = [
  {
    prismaCode: "P2002",
    status: 409,
    code: "DUPLICATE_RESOURCE",
  },
  {
    prismaCode: "P2003",
    status: 409,
    code: "FOREIGN_KEY_CONFLICT",
  },
  {
    prismaCode: "P2004",
    status: 409,
    code: "DATABASE_CONSTRAINT_VIOLATION",
  },
  {
    prismaCode: "P2025",
    status: 404,
    code: "RESOURCE_NOT_FOUND",
  },
  {
    prismaCode: "P2024",
    status: 503,
    code: "DATABASE_UNAVAILABLE",
  },
  {
    prismaCode: "P1001",
    status: 503,
    code: "DATABASE_UNAVAILABLE",
  },
  {
    prismaCode: "P1002",
    status: 503,
    code: "DATABASE_UNAVAILABLE",
  },
  {
    prismaCode: "P1017",
    status: 503,
    code: "DATABASE_UNAVAILABLE",
  },
  {
    prismaCode: "P2034",
    status: 409,
    code: "TRANSACTION_CONFLICT",
  },
];

describe("WorkSphere Database Error Handling", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(
      () => {}
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ==========================================
  // Database Error Mapper Unit Tests
  // ==========================================

  describe("Database Error Mapper", () => {
    it.each(errorCases)(
      "should map $prismaCode to $code",
      ({ prismaCode, status, code }) => {
        const error = createPrismaError(prismaCode);

        const mappedError = mapDatabaseError(error);

        expect(mappedError).toBeInstanceOf(AppError);

        expect(mappedError).toMatchObject({
          statusCode: status,
          code,
        });

        expect(mappedError?.message).not.toContain(
          sensitiveMessage
        );
      }
    );

    it("should return null for an unknown Prisma error code", () => {
      const error = createPrismaError("P9999");

      expect(mapDatabaseError(error)).toBeNull();
    });

    it("should return null for a regular JavaScript error", () => {
      expect(
        mapDatabaseError(new Error("Unexpected error"))
      ).toBeNull();
    });

    it.each([null, undefined, "error", 123, {}])(
      "should return null for unsupported error values",
      (value) => {
        expect(mapDatabaseError(value)).toBeNull();
      }
    );

    it("should not trust objects containing a fake Prisma error code", () => {
      expect(
        mapDatabaseError({
          code: "P2002",
          message: "Fake database error",
        })
      ).toBeNull();
    });

    it("should map a database initialization connection error", () => {
      const error =
        new Prisma.PrismaClientInitializationError(
          sensitiveMessage,
          "7.10.1",
          "P1001"
        );

      expect(mapDatabaseError(error)).toMatchObject({
        statusCode: 503,
        code: "DATABASE_UNAVAILABLE",
      });
    });

    it("should return null for an unknown initialization error code", () => {
      const error =
        new Prisma.PrismaClientInitializationError(
          sensitiveMessage,
          "7.10.1",
          "P9999"
        );

      expect(mapDatabaseError(error)).toBeNull();
    });

    it("should return null for initialization errors without a code", () => {
      const error =
        new Prisma.PrismaClientInitializationError(
          sensitiveMessage,
          "7.10.1"
        );

      expect(mapDatabaseError(error)).toBeNull();
    });

    it("should return null for Prisma validation errors", () => {
      const error =
        new Prisma.PrismaClientValidationError(
          sensitiveMessage,
          {
            clientVersion: "7.10.1",
          }
        );

      expect(mapDatabaseError(error)).toBeNull();
    });

    it("should return null for unknown Prisma request errors", () => {
      const error =
        new Prisma.PrismaClientUnknownRequestError(
          sensitiveMessage,
          {
            clientVersion: "7.10.1",
          }
        );

      expect(mapDatabaseError(error)).toBeNull();
    });
  });

  // ==========================================
  // Express Error Middleware API Tests
  // ==========================================

  describe("Database Error HTTP Responses", () => {
    function createTestApp(error: unknown) {
      const app = express();

      app.get("/database-error", async () => {
        throw error;
      });

      app.use(errorMiddleware);

      return app;
    }

    it.each(errorCases)(
      "should return HTTP $status for Prisma error $prismaCode",
      async ({ prismaCode, status, code }) => {
        const app = createTestApp(
          createPrismaError(prismaCode)
        );

        const response = await request(app).get(
          "/database-error"
        );

        expect(response.status).toBe(status);

        expect(response.body).toEqual({
          success: false,
          error: {
            code,
            message: expect.any(String),
          },
        });

        expect(
          JSON.stringify(response.body)
        ).not.toContain(sensitiveMessage);
      }
    );

    it("should return HTTP 500 for unknown Prisma errors", async () => {
      const app = createTestApp(
        createPrismaError("P9999")
      );

      const response = await request(app).get(
        "/database-error"
      );

      expect(response.status).toBe(500);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred",
        },
      });
    });

    it("should not expose database error metadata or stack traces", async () => {
      const app = createTestApp(
        createPrismaError("P2002")
      );

      const response = await request(app).get(
        "/database-error"
      );

      expect(response.body).not.toHaveProperty("stack");
      expect(response.body).not.toHaveProperty("meta");

      expect(
        response.body.error
      ).not.toHaveProperty("stack");

      expect(
        response.body.error
      ).not.toHaveProperty("meta");

      expect(
        JSON.stringify(response.body)
      ).not.toContain(sensitiveMessage);
    });

    it("should log database errors without sensitive details", async () => {
      const app = createTestApp(
        createPrismaError("P2002")
      );

      await request(app).get("/database-error");

      expect(console.error).toHaveBeenCalledWith(
        "Database operation failed:",
        {
          code: "DUPLICATE_RESOURCE",
          statusCode: 409,
        }
      );

      expect(
        JSON.stringify(
          vi.mocked(console.error).mock.calls
        )
      ).not.toContain(sensitiveMessage);
    });

    it("should log unexpected errors without sensitive details", async () => {
      const app = createTestApp(
        new Error(sensitiveMessage)
      );

      const response = await request(app).get(
        "/database-error"
      );

      expect(response.status).toBe(500);

      expect(console.error).toHaveBeenCalledWith(
        "Unhandled application error:",
        {
          type: "Error",
        }
      );

      expect(
        JSON.stringify(
          vi.mocked(console.error).mock.calls
        )
      ).not.toContain(sensitiveMessage);
    });

    it("should safely handle non-Error exceptions", async () => {
      const app = createTestApp(sensitiveMessage);

      const response = await request(app).get(
        "/database-error"
      );

      expect(response.status).toBe(500);

      expect(console.error).toHaveBeenCalledWith(
        "Unhandled application error:",
        {
          type: "string",
        }
      );

      expect(
        JSON.stringify(response.body)
      ).not.toContain(sensitiveMessage);
    });
  });
});
