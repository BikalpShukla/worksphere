import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
vi.mock("@/lib/env", () => ({
  env: {
    API_BASE_URL: "http://localhost:5000/api/v1",
  },
}));
import {
  healthSchema,
  readinessSchema,
  getBackendHealth,
  getBackendReadiness,
} from "./health.service";
const health = {
  success: true,
  status: "healthy",
  service: "worksphere-backend",
  environment: "test",
  timestamp: "2026-12-03T10:00:00.000Z",
  uptime: 3600,
};
const ready = {
  success: true,
  status: "ready",
  service: "worksphere-backend",
  checks: { database: "healthy" },
  timestamp: "2026-12-03T10:00:00.000Z",
};
const notReady = {
  ...ready,
  success: false,
  status: "not_ready",
  checks: { database: "unavailable" },
};
function mockResponse(payload: unknown, status: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status,
        headers: { "Content-Type": "application/json" },
      })
    )
  );
}
afterEach(() => {
  vi.unstubAllGlobals();
});
describe("Platform health contracts", () => {
  it("accepts valid backend health", () => {
    expect(healthSchema.parse(health)).toEqual(health);
  });
  it("rejects negative uptime", () => {
    expect(
      healthSchema.safeParse({ ...health, uptime: -1 }).success
    ).toBe(false);
  });
  it("rejects an invalid service name", () => {
    expect(
      healthSchema.safeParse({ ...health, service: "unknown" }).success
    ).toBe(false);
  });
  it("accepts database readiness", () => {
    expect(readinessSchema.parse(ready)).toEqual(ready);
  });
  it("accepts database unavailability", () => {
    expect(readinessSchema.parse(notReady)).toEqual(notReady);
  });
  it("rejects inconsistent readiness", () => {
    expect(
      readinessSchema.safeParse({
        ...ready,
        checks: { database: "unavailable" },
      }).success
    ).toBe(false);
  });
  it("fetches backend health", async () => {
    mockResponse(health, 200);
    await expect(getBackendHealth()).resolves.toEqual(health);
  });
  it("fetches readiness with HTTP 200", async () => {
    mockResponse(ready, 200);
    await expect(getBackendReadiness()).resolves.toEqual(ready);
  });
  it("handles HTTP 503 as valid unavailability", async () => {
    mockResponse(notReady, 503);
    await expect(getBackendReadiness()).resolves.toEqual(notReady);
  });
  it("rejects unexpected HTTP status", async () => {
    mockResponse({}, 500);
    await expect(getBackendReadiness()).rejects.toThrow(
      "Readiness check failed"
    );
  });
  it("rejects inconsistent HTTP status", async () => {
    mockResponse(ready, 503);
    await expect(getBackendReadiness()).rejects.toThrow(
      "Invalid readiness response"
    );
  });
  it("rejects malformed readiness data", async () => {
    mockResponse({ status: "ready" }, 200);
    await expect(getBackendReadiness()).rejects.toThrow();
  });
});
