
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

  it("should initialize NODE_ENV as test", () => {
    expect(process.env.NODE_ENV).toBe("test");
  });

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

  it("should not load root dotenv configuration in test mode", async () => {
    const { env } = await import("../src/config/env");

    expect(env.NODE_ENV).toBe("test");

    expect(dotenv.config).not.toHaveBeenCalled();
  });

  it("should load dotenv configuration in development mode", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const { env } = await import("../src/config/env");

    expect(env.NODE_ENV).toBe("development");

    expect(dotenv.config).toHaveBeenCalledTimes(1);

    expect(dotenv.config).toHaveBeenCalledWith({
      path: expect.stringMatching(/[\\/]\.env$/),
    });
  });

  it("should load dotenv configuration in production mode", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const { env } = await import("../src/config/env");

    expect(env.NODE_ENV).toBe("production");

    expect(dotenv.config).toHaveBeenCalledTimes(1);
  });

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

  it("should expose validated isolated environment configuration", async () => {
    const { env } = await import("../src/config/env");

    expect(env).toEqual({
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
    });
  });
});
