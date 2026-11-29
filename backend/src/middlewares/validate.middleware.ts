import type { RequestHandler } from "express";
import { z } from "zod";

type RequestSchemas = {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
};

export function validate(
  schemas: RequestSchemas
): RequestHandler {
  return (req, res, next): void => {
    const validated: Record<string, unknown> = {};

    const errors: {
      field: string;
      message: string;
    }[] = [];

    const sources = ["body", "params", "query"] as const;

    for (const source of sources) {
      const schema = schemas[source];

      if (!schema) {
        continue;
      }

      const result = schema.safeParse(req[source]);

      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            field: [source, ...issue.path].join("."),
            message: issue.message,
          });
        }
      } else {
        validated[source] = result.data;
      }
    }

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: errors,
        },
      });

      return;
    }

    res.locals.validated = validated;

    next();
  };
}