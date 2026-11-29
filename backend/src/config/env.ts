
import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";

// Do not load development secrets during automated tests
if (process.env.NODE_ENV !== "test") {
  dotenv.config({
    path: path.resolve(__dirname, "../../../.env"),
  });
}

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(5000),

  CORS_ORIGIN: z.url().default("http://localhost:3000"),

  DATABASE_URL: z
    .url()
    .refine(
      (value) =>
        value.startsWith("postgresql://") ||
        value.startsWith("postgres://"),
      {
        message:
          "DATABASE_URL must be a PostgreSQL connection URL",
      }
    ),

  DATABASE_POOL_MAX: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(10),

  DATABASE_CONNECTION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(60000)
    .default(5000),

  DATABASE_IDLE_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(300000)
    .default(30000),

  DATABASE_STATEMENT_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(120000)
    .default(5000),

  DATABASE_LOCK_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(100)
    .max(60000)
    .default(2000),
}).refine(
  (config) =>
    config.DATABASE_LOCK_TIMEOUT_MS <
    config.DATABASE_STATEMENT_TIMEOUT_MS,
  {
    path: ["DATABASE_LOCK_TIMEOUT_MS"],
    message:
      "Lock timeout must be less than statement timeout",
  }
);

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const invalidFields = result.error.issues.map(
    (issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })
  );

  console.error(
    "Invalid environment configuration:",
    invalidFields
  );

  throw new Error("Environment validation failed");
}

export const env = result.data;
