import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";

// ==========================================
// Environment loading
// ==========================================

// Do not load development secrets during automated tests
if (process.env.NODE_ENV !== "test") {
  dotenv.config({
    path: path.resolve(__dirname, "../../../.env"),
  });
}

// Fixed secret reserved exclusively for automated tests
const TEST_ONLY_JWT_SECRET =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

// ==========================================
// Environment validation schema
// ==========================================

const envSchema = z
  .object({
    // ==========================================
    // Application configuration
    // ==========================================

    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    PORT: z.coerce
      .number()
      .int()
      .min(1)
      .max(65535)
      .default(5000),

    CORS_ORIGIN: z
      .url()
      .default("http://localhost:3000"),

    // ==========================================
    // Database configuration
    // ==========================================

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

    // ==========================================
    // JWT access token configuration
    // ==========================================

    JWT_ACCESS_SECRET: z
      .string()
      .regex(/^[0-9a-f]{64}$/, {
        message:
          "JWT access secret must contain exactly 64 lowercase hexadecimal characters",
      }),

    JWT_ACCESS_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(60)
      .max(900)
      .default(900),

    JWT_ISSUER: z
      .string()
      .trim()
      .min(1)
      .max(200),

    JWT_AUDIENCE: z
      .string()
      .trim()
      .min(1)
      .max(200),

    // ==========================================
    // Refresh token configuration
    // ==========================================

    REFRESH_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(3600)
      .max(2592000)
      .default(604800),

    AUTH_COOKIE_NAME: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[A-Za-z0-9_-]+$/, {
        message:
          "Authentication cookie name contains invalid characters",
      })
      .default("worksphere_refresh_token"),

    // ==========================================
    // Authentication rate limiting
    // ==========================================

    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(3600000)
      .default(900000),

    AUTH_RATE_LIMIT_MAX: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(10),
  })

  // ==========================================
  // Cross-field database validation
  // ==========================================

  .refine(
    (config) =>
      config.DATABASE_LOCK_TIMEOUT_MS <
      config.DATABASE_STATEMENT_TIMEOUT_MS,
    {
      path: ["DATABASE_LOCK_TIMEOUT_MS"],
      message:
        "Lock timeout must be less than statement timeout",
    }
  )

  // ==========================================
  // Cross-field authentication validation
  // ==========================================

  .refine(
    (config) =>
      config.NODE_ENV === "test" ||
      config.JWT_ACCESS_SECRET !== TEST_ONLY_JWT_SECRET,
    {
      path: ["JWT_ACCESS_SECRET"],
      message:
        "Test-only JWT secret cannot be used outside the test environment",
    }
  );

// ==========================================
// Validate environment configuration
// ==========================================

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const invalidFields = result.error.issues.map(
    (issue) => ({
      field: issue.path.join("."),

      // Never expose JWT secret values in error logs
      message:
        issue.path[0] === "JWT_ACCESS_SECRET"
          ? "Invalid or unsafe JWT access secret"
          : issue.message,
    })
  );

  console.error(
    "Invalid environment configuration:",
    invalidFields
  );

  throw new Error("Environment validation failed");
}

// Export validated and typed configuration
export const env = result.data;