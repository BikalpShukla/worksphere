
// ==========================================
// WorkSphere Automated Test Environment
// ==========================================

// Always use isolated test configuration
process.env.NODE_ENV = "test";

process.env.PORT = "5000";

process.env.CORS_ORIGIN =
  "http://localhost:3000";

// Non-production placeholder database credentials
process.env.DATABASE_URL =
  "postgresql://test:test@127.0.0.1:1/worksphere_test";

process.env.DATABASE_POOL_MAX = "10";

process.env.DATABASE_CONNECTION_TIMEOUT_MS = "5000";

process.env.DATABASE_IDLE_TIMEOUT_MS = "30000";

process.env.DATABASE_STATEMENT_TIMEOUT_MS = "5000";

process.env.DATABASE_LOCK_TIMEOUT_MS = "2000";

// Prevent accidental development database seeding
process.env.ALLOW_DATABASE_SEED = "false";

// Remove inherited development database configuration
delete process.env.POSTGRES_DB;
delete process.env.POSTGRES_USER;
delete process.env.POSTGRES_PASSWORD;
delete process.env.POSTGRES_HOST;
delete process.env.POSTGRES_PORT;
delete process.env.SEED_PASSWORD;
