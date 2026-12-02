import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

describe("Frontend Environment Configuration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function loadEnvironment(
    value: string | undefined
  ) {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_BASE_URL",
      value
    );

    return import("./env");
  }

  it.each([
    [
      "http://localhost:5000/api/v1",
      "http://localhost:5000/api/v1",
    ],
    [
      "https://api.worksphere.example/api/v1",
      "https://api.worksphere.example/api/v1",
    ],
    [
      "http://localhost:5000/api/v1/",
      "http://localhost:5000/api/v1",
    ],
    [
      "http://localhost:5000/api/v1///",
      "http://localhost:5000/api/v1",
    ],
  ])(
    "should normalize valid API URL %s",
    async (input, expected) => {
      const { env } =
        await loadEnvironment(input);

      expect(env.API_BASE_URL).toBe(expected);
    }
  );

  it.each([
    undefined,
    "",
    "invalid-url",
    "ftp://localhost/api/v1",
    "http://user:password@localhost/api/v1",
    "http://localhost/api/v1?debug=true",
    "http://localhost/api/v1#fragment",
  ])(
    "should reject invalid API URL %s",
    async (value) => {
      await expect(
        loadEnvironment(value)
      ).rejects.toThrow(
        "Invalid frontend environment configuration"
      );
    }
  );

  it("should freeze environment configuration", async () => {
    const { env } = await loadEnvironment(
      "http://localhost:5000/api/v1"
    );

    expect(Object.isFrozen(env)).toBe(true);
  });
});