import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

vi.mock("dotenv", () => ({
  default: {
    config: vi.fn(),
  },
}));

const TEST_JWT_SECRET =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const ALTERNATIVE_TEST_SECRET = "a".repeat(64);

describe("WorkSphere Authentication Environment Tests", () => {
  beforeEach(() => {
    vi.resetModules();

    vi.stubEnv("NODE_ENV", "test");

    vi.stubEnv(
      "DATABASE_URL",
      "postgresql://test:test@127.0.0.1:1/worksphere_test"
    );

    vi.stubEnv("JWT_ACCESS_SECRET", TEST_JWT_SECRET);
    vi.stubEnv("JWT_ACCESS_TTL_SECONDS", "900");
    vi.stubEnv("JWT_ISSUER", "worksphere-test-backend");
    vi.stubEnv("JWT_AUDIENCE", "worksphere-test-api");

    vi.stubEnv("REFRESH_TOKEN_TTL_SECONDS", "604800");
    vi.stubEnv(
      "AUTH_COOKIE_NAME",
      "worksphere_test_refresh_token"
    );

    vi.stubEnv("AUTH_RATE_LIMIT_WINDOW_MS", "900000");
    vi.stubEnv("AUTH_RATE_LIMIT_MAX", "10");

    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  // ==========================================
  // Valid authentication configuration
  // ==========================================

  it("should accept valid authentication configuration", async () => {
    const { env } = await import("../src/config/env");

    expect(env.JWT_ACCESS_SECRET).toBe(TEST_JWT_SECRET);
    expect(env.JWT_ACCESS_TTL_SECONDS).toBe(900);
    expect(env.JWT_ISSUER).toBe("worksphere-test-backend");
    expect(env.JWT_AUDIENCE).toBe("worksphere-test-api");

    expect(env.REFRESH_TOKEN_TTL_SECONDS).toBe(604800);

    expect(env.AUTH_COOKIE_NAME).toBe(
      "worksphere_test_refresh_token"
    );

    expect(env.AUTH_RATE_LIMIT_WINDOW_MS).toBe(900000);
    expect(env.AUTH_RATE_LIMIT_MAX).toBe(10);
  });

  // ==========================================
  // JWT secret validation
  // ==========================================

  it("should reject a missing JWT secret", async () => {
    vi.stubEnv("JWT_ACCESS_SECRET", undefined);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it.each([
    "",
    "short-secret",
    "a".repeat(63),
    "a".repeat(65),
    "g".repeat(64),
    "A".repeat(64),
    " ".repeat(64),
  ])("should reject invalid JWT secret case %#", async (secret) => {
    vi.stubEnv("JWT_ACCESS_SECRET", secret);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it("should accept a valid lowercase hexadecimal secret", async () => {
    vi.stubEnv("JWT_ACCESS_SECRET", ALTERNATIVE_TEST_SECRET);

    const { env } = await import("../src/config/env");

    expect(env.JWT_ACCESS_SECRET).toBe(
      ALTERNATIVE_TEST_SECRET
    );
  });

  // ==========================================
  // Test secret isolation
  // ==========================================

  it("should allow the fixed secret in test mode", async () => {
    const { env } = await import("../src/config/env");

    expect(env.NODE_ENV).toBe("test");
    expect(env.JWT_ACCESS_SECRET).toBe(TEST_JWT_SECRET);
  });

  it.each(["development", "production"])(
    "should reject the fixed test secret in %s mode",
    async (environment) => {
      vi.stubEnv("NODE_ENV", environment);

      await expect(
        import("../src/config/env")
      ).rejects.toThrow("Environment validation failed");
    }
  );

  it.each(["development", "production"])(
    "should accept an alternative valid secret in %s mode",
    async (environment) => {
      vi.stubEnv("NODE_ENV", environment);
      vi.stubEnv(
        "JWT_ACCESS_SECRET",
        ALTERNATIVE_TEST_SECRET
      );

      const { env } = await import("../src/config/env");

      expect(env.NODE_ENV).toBe(environment);

      expect(env.JWT_ACCESS_SECRET).toBe(
        ALTERNATIVE_TEST_SECRET
      );
    }
  );

  // ==========================================
  // JWT access token expiry
  // ==========================================

  it.each([
    "",
    "0",
    "-1",
    "59",
    "901",
    "invalid",
    "300.5",
  ])("should reject invalid access token TTL: %s", async (value) => {
    vi.stubEnv("JWT_ACCESS_TTL_SECONDS", value);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it.each(["60", "900"])(
    "should accept access token TTL boundary: %s",
    async (value) => {
      vi.stubEnv("JWT_ACCESS_TTL_SECONDS", value);

      const { env } = await import("../src/config/env");

      expect(env.JWT_ACCESS_TTL_SECONDS).toBe(Number(value));
    }
  );

  // ==========================================
  // JWT issuer validation
  // ==========================================

  it.each([
    undefined,
    "",
    "   ",
    "a".repeat(201),
  ])("should reject invalid JWT issuer case %#", async (value) => {
    vi.stubEnv("JWT_ISSUER", value);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  // ==========================================
  // JWT audience validation
  // ==========================================

  it.each([
    undefined,
    "",
    "   ",
    "a".repeat(201),
  ])("should reject invalid JWT audience case %#", async (value) => {
    vi.stubEnv("JWT_AUDIENCE", value);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it("should trim issuer and audience values", async () => {
    vi.stubEnv("JWT_ISSUER", "  worksphere-backend  ");
    vi.stubEnv("JWT_AUDIENCE", "  worksphere-api  ");

    const { env } = await import("../src/config/env");

    expect(env.JWT_ISSUER).toBe("worksphere-backend");
    expect(env.JWT_AUDIENCE).toBe("worksphere-api");
  });

  // ==========================================
  // Refresh token expiry
  // ==========================================

  it.each([
    "",
    "0",
    "-1",
    "3599",
    "2592001",
    "invalid",
    "3600.5",
  ])("should reject invalid refresh token TTL: %s", async (value) => {
    vi.stubEnv("REFRESH_TOKEN_TTL_SECONDS", value);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it.each(["3600", "2592000"])(
    "should accept refresh token TTL boundary: %s",
    async (value) => {
      vi.stubEnv("REFRESH_TOKEN_TTL_SECONDS", value);

      const { env } = await import("../src/config/env");

      expect(env.REFRESH_TOKEN_TTL_SECONDS).toBe(
        Number(value)
      );
    }
  );

  // ==========================================
  // Authentication cookie name
  // ==========================================

  it.each([
    "",
    " ",
    "invalid cookie",
    "cookie;name",
    "cookie=name",
    "cookie/name",
    "cookie@name",
    "a".repeat(101),
  ])("should reject invalid cookie name case %#", async (value) => {
    vi.stubEnv("AUTH_COOKIE_NAME", value);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it.each([
    "a",
    "worksphere_refresh_token",
    "worksphere-refresh-token",
    "a".repeat(100),
  ])("should accept valid cookie name case %#", async (value) => {
    vi.stubEnv("AUTH_COOKIE_NAME", value);

    const { env } = await import("../src/config/env");

    expect(env.AUTH_COOKIE_NAME).toBe(value);
  });

  // ==========================================
  // Authentication rate limit window
  // ==========================================

  it.each([
    "",
    "0",
    "-1",
    "999",
    "3600001",
    "invalid",
    "1000.5",
  ])("should reject invalid rate limit window: %s", async (value) => {
    vi.stubEnv("AUTH_RATE_LIMIT_WINDOW_MS", value);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it.each(["1000", "3600000"])(
    "should accept rate limit window boundary: %s",
    async (value) => {
      vi.stubEnv("AUTH_RATE_LIMIT_WINDOW_MS", value);

      const { env } = await import("../src/config/env");

      expect(env.AUTH_RATE_LIMIT_WINDOW_MS).toBe(
        Number(value)
      );
    }
  );

  // ==========================================
  // Authentication rate limit maximum
  // ==========================================

  it.each([
    "",
    "0",
    "-1",
    "101",
    "invalid",
    "5.5",
  ])("should reject invalid rate limit maximum: %s", async (value) => {
    vi.stubEnv("AUTH_RATE_LIMIT_MAX", value);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");
  });

  it.each(["1", "100"])(
    "should accept rate limit maximum boundary: %s",
    async (value) => {
      vi.stubEnv("AUTH_RATE_LIMIT_MAX", value);

      const { env } = await import("../src/config/env");

      expect(env.AUTH_RATE_LIMIT_MAX).toBe(Number(value));
    }
  );

  // ==========================================
  // Default authentication configuration
  // ==========================================

  it("should apply default authentication configuration", async () => {
    vi.stubEnv("JWT_ACCESS_TTL_SECONDS", undefined);
    vi.stubEnv("REFRESH_TOKEN_TTL_SECONDS", undefined);
    vi.stubEnv("AUTH_COOKIE_NAME", undefined);
    vi.stubEnv("AUTH_RATE_LIMIT_WINDOW_MS", undefined);
    vi.stubEnv("AUTH_RATE_LIMIT_MAX", undefined);

    const { env } = await import("../src/config/env");

    expect(env.JWT_ACCESS_TTL_SECONDS).toBe(900);
    expect(env.REFRESH_TOKEN_TTL_SECONDS).toBe(604800);

    expect(env.AUTH_COOKIE_NAME).toBe(
      "worksphere_refresh_token"
    );

    expect(env.AUTH_RATE_LIMIT_WINDOW_MS).toBe(900000);
    expect(env.AUTH_RATE_LIMIT_MAX).toBe(10);
  });

  // ==========================================
  // Secure error logging
  // ==========================================

  it("should never expose an invalid JWT secret in error logs", async () => {
    const invalidSecret = "sensitive-invalid-jwt-secret";

    vi.stubEnv("JWT_ACCESS_SECRET", invalidSecret);

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");

    expect(console.error).toHaveBeenCalledWith(
      "Invalid environment configuration:",
      expect.arrayContaining([
        {
          field: "JWT_ACCESS_SECRET",
          message: "Invalid or unsafe JWT access secret",
        },
      ])
    );

    const loggedErrors = JSON.stringify(
      vi.mocked(console.error).mock.calls
    );

    expect(loggedErrors).not.toContain(invalidSecret);
  });

  it("should never expose the fixed test secret when rejected in production", async () => {
    vi.stubEnv("NODE_ENV", "production");

    await expect(
      import("../src/config/env")
    ).rejects.toThrow("Environment validation failed");

    expect(console.error).toHaveBeenCalled();

    const loggedErrors = JSON.stringify(
      vi.mocked(console.error).mock.calls
    );

    expect(loggedErrors).not.toContain(TEST_JWT_SECRET);
  });
});