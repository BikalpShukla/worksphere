import dotenv from "dotenv";
import path from "node:path";

// ==========================================
// WorkSphere Integration Test Environment
// ==========================================

// Read the dedicated integration environment
const result = dotenv.config({
  path: path.resolve(
    __dirname,
    "../../../.env.test"
  ),
  override: true,
});

if (result.error || !result.parsed) {
  throw new Error(
    "Integration test environment could not be loaded."
  );
}

const databaseUrl = result.parsed.DATABASE_URL;

if (result.parsed.NODE_ENV !== "test") {
  throw new Error(
    "Integration tests require NODE_ENV=test."
  );
}

if (!databaseUrl) {
  throw new Error(
    "Integration DATABASE_URL is required."
  );
}

// ==========================================
// Database isolation
// ==========================================

const parsedUrl = new URL(databaseUrl);

// Reject unsafe database targets
if (
  parsedUrl.protocol !== "postgresql:" ||
  parsedUrl.hostname !== "127.0.0.1" ||
  parsedUrl.port !== "5434" ||
  parsedUrl.pathname !== "/worksphere_test" ||
  parsedUrl.username !== "worksphere_test_user" ||
  parsedUrl.searchParams.get("schema") !== "public"
) {
  throw new Error(
    "Unsafe integration database configuration. Tests blocked."
  );
}

// ==========================================
// Authentication isolation
// ==========================================

const expectedTestSecret =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const expectedAuthConfig = {
  JWT_ACCESS_SECRET: expectedTestSecret,
  JWT_ACCESS_TTL_SECONDS: "900",
  JWT_ISSUER: "worksphere-test-backend",
  JWT_AUDIENCE: "worksphere-test-api",
  REFRESH_TOKEN_TTL_SECONDS: "604800",
  AUTH_COOKIE_NAME: "worksphere_test_refresh_token",
  AUTH_RATE_LIMIT_WINDOW_MS: "900000",
  AUTH_RATE_LIMIT_MAX: "10",
};

// Validate authentication configuration directly
// from the dedicated integration environment file.
for (const [key, expectedValue] of Object.entries(
  expectedAuthConfig
)) {
  if (result.parsed[key] !== expectedValue) {
    throw new Error(
      `Unsafe or invalid integration authentication configuration: ${key}`
    );
  }
}

// ==========================================
// Enforce isolated test configuration
// ==========================================

process.env.NODE_ENV = "test";

process.env.DATABASE_URL = databaseUrl;

// Override inherited authentication variables
for (const [key, value] of Object.entries(
  expectedAuthConfig
)) {
  process.env[key] = value;
}

// Prevent accidental database seeding
process.env.ALLOW_DATABASE_SEED = "false";

delete process.env.SEED_PASSWORD;