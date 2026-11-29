
import {
  describe,
  it,
  expect,
} from "vitest";

import { Prisma } from "../src/generated/prisma/client";

import { AppError } from "../src/errors/AppError";

import {
  mapDatabaseError,
} from "../src/errors/database-error.mapper";

// ----------------------------------------
// Raw Prisma error factory
// ----------------------------------------

function createRawError(
  meta?: Record<string, unknown>,
  message = "Raw database operation failed"
): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(
    message,
    {
      code: "P2010",
      clientVersion: "7.10.1",
      ...(meta === undefined ? {} : { meta }),
    }
  );
}

// ----------------------------------------
// Mapping assertion helper
// ----------------------------------------

function expectMappedError(
  error: unknown,
  code: string,
  statusCode: number
): void {
  const mapped = mapDatabaseError(error);

  expect(mapped).toBeInstanceOf(AppError);

  expect(mapped).toMatchObject({
    code,
    statusCode,
  });
}

// ----------------------------------------
// Raw PostgreSQL error mapping tests
// ----------------------------------------

describe("WorkSphere Raw Database Error Mapping", () => {
  // ----------------------------------------
  // 1-6. PostgreSQL constraint and
  // transaction error mappings
  // ----------------------------------------

  it.each([
    {
      sqlState: "23505",
      code: "DUPLICATE_RESOURCE",
      statusCode: 409,
    },
    {
      sqlState: "23503",
      code: "FOREIGN_KEY_CONFLICT",
      statusCode: 409,
    },
    {
      sqlState: "23514",
      code: "DATABASE_CONSTRAINT_VIOLATION",
      statusCode: 409,
    },
    {
      sqlState: "23502",
      code: "DATABASE_CONSTRAINT_VIOLATION",
      statusCode: 409,
    },
    {
      sqlState: "40001",
      code: "TRANSACTION_CONFLICT",
      statusCode: 409,
    },
    {
      sqlState: "40P01",
      code: "TRANSACTION_CONFLICT",
      statusCode: 409,
    },
  ])(
    "should map PostgreSQL $sqlState to $code",
    ({ sqlState, code, statusCode }) => {
      const error = createRawError({
        code: sqlState,
      });

      expectMappedError(
        error,
        code,
        statusCode
      );
    }
  );

  // ----------------------------------------
  // 7. Statement timeout
  // ----------------------------------------

  it("should map a statement timeout to HTTP 503", () => {
    const error = createRawError({
      code: "57014",
      message:
        "canceling statement due to statement timeout",
    });

    expectMappedError(
      error,
      "DATABASE_STATEMENT_TIMEOUT",
      503
    );
  });

  // ----------------------------------------
  // 8. Timeout in error message
  // ----------------------------------------

  it("should recognize statement timeout from the error message", () => {
    const error = createRawError(
      {
        code: "57014",
      },
      "Canceling statement due to STATEMENT TIMEOUT"
    );

    expectMappedError(
      error,
      "DATABASE_STATEMENT_TIMEOUT",
      503
    );
  });

  // ----------------------------------------
  // 9. General query cancellation
  // ----------------------------------------

  it("should distinguish query cancellation from statement timeout", () => {
    const error = createRawError({
      code: "57014",
      message:
        "canceling statement due to user request",
    });

    expectMappedError(
      error,
      "DATABASE_QUERY_CANCELLED",
      503
    );
  });

  // ----------------------------------------
  // 10. Lock timeout
  // ----------------------------------------

  it("should map a lock timeout to HTTP 503", () => {
    const error = createRawError({
      code: "55P03",
      message:
        "canceling statement due to lock timeout",
    });

    expectMappedError(
      error,
      "DATABASE_LOCK_TIMEOUT",
      503
    );
  });

  // ----------------------------------------
  // 11. Lock timeout in error message
  // ----------------------------------------

  it("should recognize lock timeout from the error message", () => {
    const error = createRawError(
      {
        code: "55P03",
      },
      "Canceling statement due to LOCK TIMEOUT"
    );

    expectMappedError(
      error,
      "DATABASE_LOCK_TIMEOUT",
      503
    );
  });

  // ----------------------------------------
  // 12. Lock unavailable
  // ----------------------------------------

  it("should distinguish unavailable locks from lock timeout", () => {
    const error = createRawError({
      code: "55P03",
      message:
        "could not obtain lock on row",
    });

    expectMappedError(
      error,
      "DATABASE_LOCK_UNAVAILABLE",
      503
    );
  });

  // ----------------------------------------
  // 13-16. Supported metadata fields
  // ----------------------------------------

  it.each([
    "originalCode",
    "code",
    "sqlState",
    "sqlstate",
  ])(
    "should extract SQLSTATE from the %s metadata field",
    (field) => {
      const error = createRawError({
        [field]: "23505",
      });

      expectMappedError(
        error,
        "DUPLICATE_RESOURCE",
        409
      );
    }
  );

  // ----------------------------------------
  // 17. Driver adapter metadata
  // ----------------------------------------

  it("should extract SQLSTATE from nested driver adapter metadata", () => {
    const error = createRawError({
      driverAdapterError: {
        cause: {
          originalCode: "23514",
        },
      },
    });

    expectMappedError(
      error,
      "DATABASE_CONSTRAINT_VIOLATION",
      409
    );
  });

  // ----------------------------------------
  // 18. Nested cause metadata
  // ----------------------------------------

  it("should extract SQLSTATE from nested cause metadata", () => {
    const error = createRawError({
      cause: {
        code: "23503",
      },
    });

    expectMappedError(
      error,
      "FOREIGN_KEY_CONFLICT",
      409
    );
  });

  // ----------------------------------------
  // 19. Original error metadata
  // ----------------------------------------

  it("should extract SQLSTATE from original error metadata", () => {
    const error = createRawError({
      originalError: {
        sqlState: "40P01",
      },
    });

    expectMappedError(
      error,
      "TRANSACTION_CONFLICT",
      409
    );
  });

  // ----------------------------------------
  // 20. Ignore Prisma codes
  // ----------------------------------------

  it("should ignore Prisma codes when extracting PostgreSQL SQLSTATE", () => {
    const error = createRawError({
      code: "P2010",
      cause: {
        originalCode: "23505",
      },
    });

    expectMappedError(
      error,
      "DUPLICATE_RESOURCE",
      409
    );
  });

  // ----------------------------------------
  // 21. Ignore invalid metadata values
  // ----------------------------------------

  it("should ignore invalid SQLSTATE metadata values", () => {
    const error = createRawError({
      originalCode: 23505,
      code: "INVALID",
      sqlState: "",
      sqlstate: "23503",
    });

    expectMappedError(
      error,
      "FOREIGN_KEY_CONFLICT",
      409
    );
  });

  // ----------------------------------------
  // 22. Unsupported SQLSTATE
  // ----------------------------------------

  it("should return null for an unsupported PostgreSQL SQLSTATE", () => {
    const error = createRawError({
      code: "22012",
    });

    expect(mapDatabaseError(error)).toBeNull();
  });

  // ----------------------------------------
  // 23. Missing metadata
  // ----------------------------------------

  it("should return null when raw error metadata is missing", () => {
    const error = createRawError();

    expect(mapDatabaseError(error)).toBeNull();
  });

  // ----------------------------------------
  // 24. Empty metadata
  // ----------------------------------------

  it("should return null when raw error metadata is empty", () => {
    const error = createRawError({});

    expect(mapDatabaseError(error)).toBeNull();
  });

  // ----------------------------------------
  // 25. Invalid nested metadata
  // ----------------------------------------

  it("should safely handle null and primitive nested metadata", () => {
    const error = createRawError({
      driverAdapterError: null,
      cause: "invalid cause",
      originalError: 123,
    });

    expect(mapDatabaseError(error)).toBeNull();
  });

  // ----------------------------------------
  // 26. Invalid SQLSTATE format
  // ----------------------------------------

  it("should reject malformed PostgreSQL error codes", () => {
    const error = createRawError({
      originalCode: "1234",
      code: "123456",
      sqlState: "55p03",
      sqlstate: "P2002",
    });

    expect(mapDatabaseError(error)).toBeNull();
  });

  // ----------------------------------------
  // 27. Excessively nested metadata
  // ----------------------------------------

  it("should stop extracting SQLSTATE beyond the recursion limit", () => {
    let metadata: Record<string, unknown> = {
      code: "23505",
    };

    for (let index = 0; index < 10; index++) {
      metadata = {
        cause: metadata,
      };
    }

    const error = createRawError(metadata);

    expect(mapDatabaseError(error)).toBeNull();
  });

  // ----------------------------------------
  // 28. Valid nested metadata
  // ----------------------------------------

  it("should extract SQLSTATE within the recursion limit", () => {
    let metadata: Record<string, unknown> = {
      code: "23505",
    };

    for (let index = 0; index < 8; index++) {
      metadata = {
        cause: metadata,
      };
    }

    const error = createRawError(metadata);

    expectMappedError(
      error,
      "DUPLICATE_RESOURCE",
      409
    );
  });

  // ----------------------------------------
  // 29. Sensitive database details
  // ----------------------------------------

  it("should not expose sensitive database details in mapped errors", () => {
    const sensitiveDetails =
      "postgresql://private-user:secret-password@localhost/database";

    const error = createRawError({
      code: "57014",
      message:
        `statement timeout: ${sensitiveDetails}`,
    });

    const mapped = mapDatabaseError(error);

    expect(mapped).toMatchObject({
      code: "DATABASE_STATEMENT_TIMEOUT",
      statusCode: 503,
    });

    expect(mapped?.message).not.toContain(
      sensitiveDetails
    );

    expect(mapped?.message).not.toContain(
      "secret-password"
    );
  });

  // ----------------------------------------
  // 30. Unrecognized metadata structure
  // ----------------------------------------

  it("should not map arbitrary text containing a PostgreSQL error code", () => {
    const error = createRawError({
      message: "Unexpected error 23505",
      details: "Database constraint failure",
    });

    expect(mapDatabaseError(error)).toBeNull();
  });
});
