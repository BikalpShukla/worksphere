
import { Prisma } from "../generated/prisma/client";
import { AppError } from "./AppError";

function mapKnownErrorCode(
  code: string
): AppError | null {
  switch (code) {
    case "P2002":
      return new AppError(
        "A resource with the same unique value already exists",
        409,
        "DUPLICATE_RESOURCE"
      );

    case "P2003":
      return new AppError(
        "The operation conflicts with a related resource",
        409,
        "FOREIGN_KEY_CONFLICT"
      );

    case "P2004":
      return new AppError(
        "The operation violates a database constraint",
        409,
        "DATABASE_CONSTRAINT_VIOLATION"
      );

    case "P2025":
      return new AppError(
        "The requested resource was not found",
        404,
        "RESOURCE_NOT_FOUND"
      );

    case "P2024":
    case "P1001":
    case "P1002":
    case "P1017":
      return new AppError(
        "Database service is temporarily unavailable",
        503,
        "DATABASE_UNAVAILABLE"
      );

    case "P2034":
      return new AppError(
        "The operation conflicts with another transaction",
        409,
        "TRANSACTION_CONFLICT"
      );

    default:
      return null;
  }
}

// ----------------------------------------
// Extract PostgreSQL SQLSTATE from Prisma
// adapter error metadata.
// ----------------------------------------

function extractPostgresErrorCode(
  value: unknown,
  depth = 0
): string | null {
  if (
    depth > 8 ||
    typeof value !== "object" ||
    value === null
  ) {
    return null;
  }

  const metadata = value as Record<string, unknown>;

  const candidates = [
    metadata.originalCode,
    metadata.code,
    metadata.sqlState,
    metadata.sqlstate,
  ];

  for (const candidate of candidates) {
    if (
      typeof candidate === "string" &&
      /^[0-9A-Z]{5}$/.test(candidate) &&
      !/^P\d{4}$/.test(candidate)
    ) {
      return candidate;
    }
  }

  for (const key of [
    "driverAdapterError",
    "cause",
    "originalError",
  ]) {
    const code = extractPostgresErrorCode(
      metadata[key],
      depth + 1
    );

    if (code) {
      return code;
    }
  }

  return null;
}

// ----------------------------------------
// Raw PostgreSQL error mapping
// ----------------------------------------

function mapRawDatabaseError(
  error: Prisma.PrismaClientKnownRequestError
): AppError | null {
  const sqlState = extractPostgresErrorCode(
    error.meta
  );

  switch (sqlState) {
    case "23505":
      return mapKnownErrorCode("P2002");

    case "23503":
      return mapKnownErrorCode("P2003");

    case "23514":
    case "23502":
      return mapKnownErrorCode("P2004");

    case "57014": {
      const details = [
        error.message,
        JSON.stringify(error.meta),
      ].join(" ").toLowerCase();

      if (details.includes("statement timeout")) {
        return new AppError(
          "The database operation exceeded its execution time limit",
          503,
          "DATABASE_STATEMENT_TIMEOUT"
        );
      }

      return new AppError(
        "The database operation was cancelled",
        503,
        "DATABASE_QUERY_CANCELLED"
      );
    }

    case "55P03": {
      const details = [
        error.message,
        JSON.stringify(error.meta),
      ].join(" ").toLowerCase();

      if (details.includes("lock timeout")) {
        return new AppError(
          "The database resource is temporarily locked",
          503,
          "DATABASE_LOCK_TIMEOUT"
        );
      }

      return new AppError(
        "The database resource is temporarily unavailable",
        503,
        "DATABASE_LOCK_UNAVAILABLE"
      );
    }

    case "40001":
    case "40P01":
      return mapKnownErrorCode("P2034");

    default:
      return null;
  }
}

// ----------------------------------------
// Centralized database error mapper
// ----------------------------------------

export function mapDatabaseError(
  error: unknown
): AppError | null {
  if (
    error instanceof
    Prisma.PrismaClientKnownRequestError
  ) {
    if (error.code === "P2010") {
      return mapRawDatabaseError(error);
    }

    return mapKnownErrorCode(error.code);
  }

  if (
    error instanceof
    Prisma.PrismaClientInitializationError
  ) {
    return error.errorCode
      ? mapKnownErrorCode(error.errorCode)
      : null;
  }

  return null;
}
