
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import request from "supertest";

const mocks = vi.hoisted(() => ({
  checkDatabaseHealth: vi.fn(),
}));

vi.mock("../src/config/database", () => ({
  checkDatabaseHealth: mocks.checkDatabaseHealth,
}));

import app from "../src/app";

describe("WorkSphere Readiness API Tests", () => {
  beforeEach(() => {
    mocks.checkDatabaseHealth.mockReset();
    mocks.checkDatabaseHealth.mockResolvedValue(true);
  });

  it("should return HTTP 200 when database is healthy", async () => {
    const response = await request(app).get(
      "/api/v1/health/ready"
    );

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.status).toBe("ready");
    expect(response.body.checks.database).toBe("healthy");
  });

  it("should return HTTP 503 when database is unavailable", async () => {
    mocks.checkDatabaseHealth.mockResolvedValue(false);

    const response = await request(app).get(
      "/api/v1/health/ready"
    );

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.status).toBe("not_ready");
    expect(response.body.checks.database).toBe(
      "unavailable"
    );
  });

  it("should keep liveness independent of database availability", async () => {
    mocks.checkDatabaseHealth.mockResolvedValue(false);

    const response = await request(app).get(
      "/api/v1/health"
    );

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("healthy");

    expect(
      mocks.checkDatabaseHealth
    ).not.toHaveBeenCalled();
  });

  it("should return a valid ISO timestamp", async () => {
    const response = await request(app).get(
      "/api/v1/health/ready"
    );

    expect(
      new Date(response.body.timestamp).toISOString()
    ).toBe(response.body.timestamp);
  });

  it("should prevent readiness response caching", async () => {
    const response = await request(app).get(
      "/api/v1/health/ready"
    );

    expect(response.headers["cache-control"]).toBe(
      "no-store"
    );
  });

  it("should recover readiness after database restoration", async () => {
    mocks.checkDatabaseHealth
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const unavailable = await request(app).get(
      "/api/v1/health/ready"
    );

    expect(unavailable.status).toBe(503);

    const recovered = await request(app).get(
      "/api/v1/health/ready"
    );

    expect(recovered.status).toBe(200);
    expect(recovered.body.status).toBe("ready");
  });
});