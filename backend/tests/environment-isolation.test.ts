import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

import dotenv from "dotenv";

vi.mock("dotenv", () => ({
  default: {
    config: vi.fn(),
  },
}));

// ==========================================
// Test-only authentication constants
// ==========================================

const TEST_JWT_SECRET =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const ALTERNATIVE_TEST_SECRET = "b".repeat(64);

const EXPECTED_AUTH_CONFIG = {
  JWT_ACCESS_SECRET: TEST_JWT_SECRET,
  JWT_ACCESS_TTL_SECONDS: "900",
  JWT_ISSUER: "worksphere-test-backend",
  JWT_AUDIENCE: "worksphere-test-api",
  REFRESH_TOKEN_TTL_SECONDS: "604800",
  AUTH_COOKIE_NAME: "worksphere_test_refresh_token",
  AUTH_RATE_LIMIT_WINDOW_MS: "900000",
  AUTH_RATE_LIMIT_MAX: "10",
};

describe("WorkSphere Test Environment Isolation", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  // ==========================================
  // Application environment isolation
  // ==========================================

  it("should initialize NODE_ENV as test", () => {
    expect(process.env.NODE_ENV).toBe("test");
  });

  // ==========================================
  // Database environment isolation
  // ==========================================

  it("should use isolated placeholder database credentials", () => {
    expect(process.env.DATABASE_URL).toBe(
      "postgresql://test:test@127.0.0.1:1/worksphere_test"
    );
  });

  it("should not target the development database", () => {
    const databaseUrl = new URL(
      process.env.DATABASE_URL!
    );

    expect(databaseUrl.hostname).toBe("127.0.0.1");
    expect(databaseUrl.port).toBe("1");
    expect(databaseUrl.pathname).toBe("/worksphere_test");
    expect(databaseUrl.port).not.toBe("5433");
  });

  it("should disable database seeding during tests", () => {
    expect(process.env.ALLOW_DATABASE_SEED).toBe("false");
  });

  it.each([
    "POSTGRES_DB",
    "POSTGRES_USER",
    "POSTGRES_PASSWORD",
    "POSTGRES_HOST",
    "POSTGRES_PORT",
    "SEED_PASSWORD",
  ])(
    "should remove inherited development variable %s",
    (variable) => {
      expect(process.env[variable]).toBeUndefined();
    }
  );

  // ==========================================
  // Dotenv loading isolation
  // ==========================================

  it("should not load root dotenv configuration in test mode", async () => {
    const { env } = await import("../src/config/env");

    expect(env.NODE_ENV).toBe("test");

    expect(dotenv.config).not.toHaveBeenCalled();
  });

  it("should load dotenv configuration in development mode", async () => {
    vi.stubEnv("NODE_ENV", "development");

    vi.stubEnv(
      "JWT_ACCESS_SECRET",
      ALTERNATIVE_TEST_SECRET
    );

    const { env } = await import("../src/config/env");

    expect(env.NODE_ENV).toBe("development");

    expect(dotenv.config).toHaveBeenCalledTimes(1);

    expect(dotenv.config).toHaveBeenCalledWith({
      path: expect.stringMatching(/[\\/]\.env$/),
    });
  });

  it("should load dotenv configuration in production mode", async () => {
    vi.stubEnv("NODE_ENV", "production");

    vi.stubEnv(
      "JWT_ACCESS_SECRET",
      ALTERNATIVE_TEST_SECRET
    );

    const { env } = await import("../src/config/env");

    expect(env.NODE_ENV).toBe("production");

    expect(dotenv.config).toHaveBeenCalledTimes(1);
  });

  // ==========================================
  // Missing database configuration protection
  // ==========================================

  it("should fail when test database configuration is missing", async () => {
    vi.stubEnv("DATABASE_URL", undefined);

    vi.spyOn(console, "error").mockImplementation(
      () => {}
    );

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");

    expect(dotenv.config).not.toHaveBeenCalled();
  });

  // ==========================================
  // Authentication environment isolation
  // ==========================================

  it.each(Object.entries(EXPECTED_AUTH_CONFIG))(
    "should initialize isolated authentication variable %s",
    (variable, expectedValue) => {
      expect(process.env[variable]).toBe(expectedValue);
    }
  );

  it("should use the fixed test-only JWT secret without loading development dotenv", async () => {
    const { env } = await import("../src/config/env");

    expect(env.JWT_ACCESS_SECRET).toBe(TEST_JWT_SECRET);

    expect(env.JWT_ACCESS_SECRET).toMatch(
      /^[0-9a-f]{64}$/
    );

    expect(dotenv.config).not.toHaveBeenCalled();
  });

  it("should use isolated JWT issuer and audience", async () => {
    const { env } = await import("../src/config/env");

    expect(env.JWT_ISSUER).toBe(
      "worksphere-test-backend"
    );

    expect(env.JWT_AUDIENCE).toBe(
      "worksphere-test-api"
    );

    expect(env.JWT_ISSUER).not.toBe(
      "worksphere-backend"
    );

    expect(env.JWT_AUDIENCE).not.toBe(
      "worksphere-api"
    );
  });

  it("should use an isolated authentication cookie name", async () => {
    const { env } = await import("../src/config/env");

    expect(env.AUTH_COOKIE_NAME).toBe(
      "worksphere_test_refresh_token"
    );

    expect(env.AUTH_COOKIE_NAME).not.toBe(
      "worksphere_refresh_token"
    );
  });

  it("should fail when test JWT secret is missing without loading development dotenv", async () => {
    vi.stubEnv("JWT_ACCESS_SECRET", undefined);

    vi.spyOn(console, "error").mockImplementation(
      () => {}
    );

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");

    expect(dotenv.config).not.toHaveBeenCalled();
  });

  it("should restore deterministic authentication configuration when test setup is executed", async () => {
    // Simulate inherited non-test authentication values
    for (const variable of Object.keys(
      EXPECTED_AUTH_CONFIG
    )) {
      vi.stubEnv(variable, "inherited-non-test-value");
    }

    // Re-execute the global test environment setup
    await import("./setup");

    for (const [variable, expectedValue] of Object.entries(
      EXPECTED_AUTH_CONFIG
    )) {
      expect(process.env[variable]).toBe(expectedValue);
    }

    const { env } = await import("../src/config/env");

    expect(env.NODE_ENV).toBe("test");
    expect(env.JWT_ACCESS_SECRET).toBe(TEST_JWT_SECRET);

    expect(dotenv.config).not.toHaveBeenCalled();
  });

  // ==========================================
  // Complete validated environment configuration
  // ==========================================

  it("should expose validated isolated environment configuration", async () => {
    const { env } = await import("../src/config/env");

    expect(env).toEqual({
      REDIS_HOST: "127.0.0.1",
      REDIS_PORT: 6380,
      REDIS_CONNECT_TIMEOUT_MS: 5000,
      NODE_ENV: "test",
      PORT: 5000,
      CORS_ORIGIN: "http://localhost:3000",

      DATABASE_URL:
        "postgresql://test:test@127.0.0.1:1/worksphere_test",

      DATABASE_POOL_MAX: 10,
      DATABASE_CONNECTION_TIMEOUT_MS: 5000,
      DATABASE_IDLE_TIMEOUT_MS: 30000,
      DATABASE_STATEMENT_TIMEOUT_MS: 5000,
      DATABASE_LOCK_TIMEOUT_MS: 2000,

      JWT_ACCESS_SECRET: TEST_JWT_SECRET,
      JWT_ACCESS_TTL_SECONDS: 900,
      JWT_ISSUER: "worksphere-test-backend",
      JWT_AUDIENCE: "worksphere-test-api",

      REFRESH_TOKEN_TTL_SECONDS: 604800,
      AUTH_COOKIE_NAME: "worksphere_test_refresh_token",

      AUTH_RATE_LIMIT_WINDOW_MS: 900000,
      AUTH_RATE_LIMIT_MAX: 10,
    });
  });
});
