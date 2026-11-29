
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

// Prevent unit tests from loading actual environment secrets
vi.mock("dotenv", () => ({
  default: {
    config: vi.fn(),
  },
}));

describe("WorkSphere Environment Configuration Tests", () => {
  beforeEach(() => {
    vi.resetModules();

    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("PORT", "5000");
    vi.stubEnv("CORS_ORIGIN", "http://localhost:3000");

    vi.stubEnv(
      "DATABASE_URL",
      "postgresql://test:test@localhost:5433/worksphere_test"
    );

    vi.stubEnv("DATABASE_POOL_MAX", "10");
    vi.stubEnv("DATABASE_CONNECTION_TIMEOUT_MS", "5000");
    vi.stubEnv("DATABASE_IDLE_TIMEOUT_MS", "30000");
    vi.stubEnv("DATABASE_STATEMENT_TIMEOUT_MS", "5000");
    vi.stubEnv("DATABASE_LOCK_TIMEOUT_MS", "2000");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  // ==========================================
  // Application Environment Configuration
  // ==========================================

  it("should accept valid environment configuration", async () => {
    const { env } = await import("../src/config/env");

    expect(env.NODE_ENV).toBe("test");
    expect(env.PORT).toBe(5000);
    expect(env.CORS_ORIGIN).toBe(
      "http://localhost:3000"
    );
  });

  it("should convert PORT from string to number", async () => {
    vi.stubEnv("PORT", "8080");

    const { env } = await import("../src/config/env");

    expect(env.PORT).toBe(8080);
    expect(typeof env.PORT).toBe("number");
  });

  it.each([
    "0",
    "-1",
    "65536",
    "invalid",
    "5000.5",
  ])("should reject invalid PORT: %s", async (port) => {
    vi.stubEnv("PORT", port);

    vi.spyOn(console, "error").mockImplementation(
      () => {}
    );

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it("should reject an invalid NODE_ENV", async () => {
    vi.stubEnv("NODE_ENV", "invalid");

    vi.spyOn(console, "error").mockImplementation(
      () => {}
    );

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it("should reject an invalid CORS origin URL", async () => {
    vi.stubEnv("CORS_ORIGIN", "invalid-url");

    vi.spyOn(console, "error").mockImplementation(
      () => {}
    );

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it("should log invalid configuration details", async () => {
    vi.stubEnv("PORT", "invalid");

    const consoleSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");

    expect(consoleSpy).toHaveBeenCalledWith(
      "Invalid environment configuration:",
      expect.arrayContaining([
        expect.objectContaining({
          field: "PORT",
          message: expect.any(String),
        }),
      ])
    );
  });

  // ==========================================
  // Database Environment Configuration
  // ==========================================

  it("should accept valid database configuration", async () => {
    const { env } = await import("../src/config/env");

    expect(env.DATABASE_URL).toBe(
      "postgresql://test:test@localhost:5433/worksphere_test"
    );

    expect(env.DATABASE_POOL_MAX).toBe(10);
    expect(env.DATABASE_CONNECTION_TIMEOUT_MS).toBe(5000);
    expect(env.DATABASE_IDLE_TIMEOUT_MS).toBe(30000);
  });

  it.each([
    "",
    "invalid-url",
    "https://localhost:5433/worksphere",
    "mysql://test:test@localhost:3306/worksphere",
  ])(
    "should reject invalid DATABASE_URL: %s",
    async (url) => {
      vi.stubEnv("DATABASE_URL", url);

      vi.spyOn(console, "error").mockImplementation(
        () => {}
      );

      await expect(
        import("../src/config/env")
      ).rejects.toThrow("Environment validation failed");
    }
  );

  it.each([
    "0",
    "-1",
    "101",
    "invalid",
    "5.5",
  ])(
    "should reject invalid DATABASE_POOL_MAX: %s",
    async (value) => {
      vi.stubEnv("DATABASE_POOL_MAX", value);

      vi.spyOn(console, "error").mockImplementation(
        () => {}
      );

      await expect(
        import("../src/config/env")
      ).rejects.toThrow("Environment validation failed");
    }
  );

  it.each([
    "999",
    "60001",
    "invalid",
    "1500.5",
  ])(
    "should reject invalid connection timeout: %s",
    async (value) => {
      vi.stubEnv(
        "DATABASE_CONNECTION_TIMEOUT_MS",
        value
      );

      vi.spyOn(console, "error").mockImplementation(
        () => {}
      );

      await expect(
        import("../src/config/env")
      ).rejects.toThrow("Environment validation failed");
    }
  );

  it.each([
    "999",
    "300001",
    "invalid",
    "1500.5",
  ])(
    "should reject invalid idle timeout: %s",
    async (value) => {
      vi.stubEnv(
        "DATABASE_IDLE_TIMEOUT_MS",
        value
      );

      vi.spyOn(console, "error").mockImplementation(
        () => {}
      );

      await expect(
        import("../src/config/env")
      ).rejects.toThrow("Environment validation failed");
    }
  );

  it("should accept minimum database configuration limits", async () => {
    vi.stubEnv("DATABASE_POOL_MAX", "1");
    vi.stubEnv("DATABASE_CONNECTION_TIMEOUT_MS", "1000");
    vi.stubEnv("DATABASE_IDLE_TIMEOUT_MS", "1000");

    const { env } = await import("../src/config/env");

    expect(env.DATABASE_POOL_MAX).toBe(1);
    expect(env.DATABASE_CONNECTION_TIMEOUT_MS).toBe(1000);
    expect(env.DATABASE_IDLE_TIMEOUT_MS).toBe(1000);
  });

  it("should accept maximum database configuration limits", async () => {
    vi.stubEnv("DATABASE_POOL_MAX", "100");
    vi.stubEnv("DATABASE_CONNECTION_TIMEOUT_MS", "60000");
    vi.stubEnv("DATABASE_IDLE_TIMEOUT_MS", "300000");

    const { env } = await import("../src/config/env");

    expect(env.DATABASE_POOL_MAX).toBe(100);
    expect(env.DATABASE_CONNECTION_TIMEOUT_MS).toBe(60000);
    expect(env.DATABASE_IDLE_TIMEOUT_MS).toBe(300000);
  });

  // ==========================================
  // Statement and Lock Timeout Configuration
  // ==========================================

  it("should accept valid query timeout configuration", async () => {
    const { env } = await import("../src/config/env");

    expect(
      env.DATABASE_STATEMENT_TIMEOUT_MS
    ).toBe(5000);

    expect(
      env.DATABASE_LOCK_TIMEOUT_MS
    ).toBe(2000);
  });

  it.each([
    "0",
    "999",
    "120001",
    "invalid",
    "1500.5",
  ])(
    "should reject invalid statement timeout: %s",
    async (value) => {
      vi.stubEnv(
        "DATABASE_STATEMENT_TIMEOUT_MS",
        value
      );

      vi.spyOn(console, "error").mockImplementation(
        () => {}
      );

      await expect(
        import("../src/config/env")
      ).rejects.toThrow("Environment validation failed");
    }
  );

  it.each([
    "0",
    "99",
    "60001",
    "invalid",
    "1500.5",
  ])(
    "should reject invalid lock timeout: %s",
    async (value) => {
      vi.stubEnv(
        "DATABASE_STATEMENT_TIMEOUT_MS",
        "120000"
      );

      vi.stubEnv(
        "DATABASE_LOCK_TIMEOUT_MS",
        value
      );

      vi.spyOn(console, "error").mockImplementation(
        () => {}
      );

      await expect(
        import("../src/config/env")
      ).rejects.toThrow("Environment validation failed");
    }
  );

  it("should accept minimum query timeout limits", async () => {
    vi.stubEnv(
      "DATABASE_STATEMENT_TIMEOUT_MS",
      "1000"
    );

    vi.stubEnv(
      "DATABASE_LOCK_TIMEOUT_MS",
      "100"
    );

    const { env } = await import("../src/config/env");

    expect(
      env.DATABASE_STATEMENT_TIMEOUT_MS
    ).toBe(1000);

    expect(
      env.DATABASE_LOCK_TIMEOUT_MS
    ).toBe(100);
  });

  it("should accept maximum query timeout limits", async () => {
    vi.stubEnv(
      "DATABASE_STATEMENT_TIMEOUT_MS",
      "120000"
    );

    vi.stubEnv(
      "DATABASE_LOCK_TIMEOUT_MS",
      "60000"
    );

    const { env } = await import("../src/config/env");

    expect(
      env.DATABASE_STATEMENT_TIMEOUT_MS
    ).toBe(120000);

    expect(
      env.DATABASE_LOCK_TIMEOUT_MS
    ).toBe(60000);
  });

  it("should reject lock timeout equal to statement timeout", async () => {
    vi.stubEnv(
      "DATABASE_STATEMENT_TIMEOUT_MS",
      "5000"
    );

    vi.stubEnv(
      "DATABASE_LOCK_TIMEOUT_MS",
      "5000"
    );

    vi.spyOn(console, "error").mockImplementation(
      () => {}
    );

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it("should reject lock timeout greater than statement timeout", async () => {
    vi.stubEnv(
      "DATABASE_STATEMENT_TIMEOUT_MS",
      "5000"
    );

    vi.stubEnv(
      "DATABASE_LOCK_TIMEOUT_MS",
      "6000"
    );

    vi.spyOn(console, "error").mockImplementation(
      () => {}
    );

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it("should use default query timeout configuration", async () => {
    vi.stubEnv(
      "DATABASE_STATEMENT_TIMEOUT_MS",
      undefined
    );

    vi.stubEnv(
      "DATABASE_LOCK_TIMEOUT_MS",
      undefined
    );

    const { env } = await import("../src/config/env");

    expect(
      env.DATABASE_STATEMENT_TIMEOUT_MS
    ).toBe(5000);

    expect(
      env.DATABASE_LOCK_TIMEOUT_MS
    ).toBe(2000);
  });
});
