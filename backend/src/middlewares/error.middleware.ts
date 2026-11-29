
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { AppError } from "../errors/AppError";
import {
  mapDatabaseError,
} from "../errors/database-error.mapper";

export function errorMiddleware(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  // Delegate errors when response has already started
  if (res.headersSent) {
    next(error);
    return;
  }

  // Handle custom application errors
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
      },
    });

    return;
  }

  // Handle malformed JSON request bodies
  if (
    error instanceof SyntaxError &&
    "status" in error &&
    error.status === 400
  ) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "Invalid JSON request body",
      },
    });

    return;
  }

  // Handle oversized request bodies
  if (
    error instanceof Error &&
    "status" in error &&
    error.status === 413
  ) {
    res.status(413).json({
      success: false,
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body is too large",
      },
    });

    return;
  }

  // Handle known database errors
  const databaseError = mapDatabaseError(error);

  if (databaseError) {
    console.error("Database operation failed:", {
      code: databaseError.code,
      statusCode: databaseError.statusCode,
    });

    res.status(databaseError.statusCode).json({
      success: false,
      error: {
        code: databaseError.code,
        message: databaseError.message,
      },
    });

    return;
  }

  // Log unexpected errors without exposing sensitive details
  console.error("Unhandled application error:", {
    type: error instanceof Error
      ? "Error"
      : typeof error,
  });

  // Return a safe generic error response
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred",
    },
  });
}
