import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

describe("WorkSphere Environment Configuration Tests", () => {
  beforeEach(() => {
    vi.resetModules();

    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("PORT", "5000");
    vi.stubEnv("CORS_ORIGIN", "http://localhost:3000");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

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
});