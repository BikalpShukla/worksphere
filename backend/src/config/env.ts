import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";

dotenv.config({
  path: path.resolve(__dirname, "../../../.env"),
});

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
});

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