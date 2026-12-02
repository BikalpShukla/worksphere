import { z } from "zod";
import { AppError } from "../../errors/AppError";
export function validateId(input: unknown): string {
  const parsed = z.uuid().safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      "Invalid resource identifier",
      400,
      "INVALID_RESOURCE_ID"
    );
  }
  return parsed.data;
}
export function parseInput<T>(
  schema: z.ZodType<T>,
  input: unknown
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      "Invalid request data",
      400,
      "INVALID_REQUEST_DATA"
    );
  }
  return parsed.data;
}
export function toDate(
  value: string | null
): Date | null {
  return value === null
    ? null
    : new Date(`${value}T00:00:00.000Z`);
}
export function assertDateRange(
  startDate: Date | null,
  dueDate: Date | null
): void {
  if (
    startDate &&
    dueDate &&
    startDate.getTime() > dueDate.getTime()
  ) {
    throw new AppError(
      "Due date cannot precede start date",
      400,
      "INVALID_DATE_RANGE"
    );
  }
}
export function handleDatabaseError(
  error: unknown
): never {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error
  ) {
    if (error.code === "P2002") {
      throw new AppError(
        "Resource already exists",
        409,
        "DUPLICATE_RESOURCE"
      );
    }
    if (error.code === "P2025") {
      throw new AppError(
        "Resource not found",
        404,
        "RESOURCE_NOT_FOUND"
      );
    }
    if (error.code === "P2034") {
      throw new AppError(
        "Concurrent operation detected. Please retry.",
        409,
        "CONCURRENT_OPERATION"
      );
    }
    if (error.code === "P2003") {
      throw new AppError(
        "Invalid resource relationship",
        409,
        "INVALID_RESOURCE_RELATIONSHIP"
      );
    }
  }
  throw error;
}
