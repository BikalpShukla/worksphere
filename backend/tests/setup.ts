// ==========================================
// WorkSphere Automated Test Environment
// ==========================================

// Always use isolated test configuration
process.env.NODE_ENV = "test";

process.env.PORT = "5000";

process.env.CORS_ORIGIN =
  "http://localhost:3000";

// ==========================================
// Database configuration
// ==========================================

// Non-production placeholder database credentials
process.env.DATABASE_URL =
  "postgresql://test:test@127.0.0.1:1/worksphere_test";

process.env.DATABASE_POOL_MAX = "10";

process.env.DATABASE_CONNECTION_TIMEOUT_MS = "5000";

process.env.DATABASE_IDLE_TIMEOUT_MS = "30000";

process.env.DATABASE_STATEMENT_TIMEOUT_MS = "5000";

process.env.DATABASE_LOCK_TIMEOUT_MS = "2000";

// ==========================================
// Authentication configuration
// ==========================================

// Fixed test-only secret.
// Never use this secret in development or production.
process.env.JWT_ACCESS_SECRET =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

process.env.JWT_ACCESS_TTL_SECONDS = "900";

process.env.JWT_ISSUER = "worksphere-test-backend";

process.env.JWT_AUDIENCE = "worksphere-test-api";

// Refresh token configuration
process.env.REFRESH_TOKEN_TTL_SECONDS = "604800";

process.env.AUTH_COOKIE_NAME =
  "worksphere_test_refresh_token";

// Authentication rate limiting
process.env.AUTH_RATE_LIMIT_WINDOW_MS = "900000";

process.env.AUTH_RATE_LIMIT_MAX = "10";

// ==========================================
// Environment isolation and protection
// ==========================================

// Prevent accidental development database seeding
process.env.ALLOW_DATABASE_SEED = "false";

// Remove inherited development database configuration
delete process.env.POSTGRES_DB;
delete process.env.POSTGRES_USER;
delete process.env.POSTGRES_PASSWORD;
delete process.env.POSTGRES_HOST;
delete process.env.POSTGRES_PORT;
delete process.env.SEED_PASSWORD;
// ==========================================
// Redis test configuration
// ==========================================
process.env.REDIS_HOST = "127.0.0.1";
process.env.REDIS_PORT = "6380";
process.env.REDIS_CONNECT_TIMEOUT_MS = "5000";
export {};
