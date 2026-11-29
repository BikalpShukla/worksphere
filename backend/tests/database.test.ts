
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

const mocks = vi.hoisted(() => ({
  adapter: vi.fn(),
  client: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
  queryRaw: vi.fn(),
}));

vi.mock("@prisma/adapter-pg", () => ({
  PrismaPg: mocks.adapter,
}));

vi.mock("../src/generated/prisma/client", () => ({
  PrismaClient: mocks.client,
}));

vi.mock("../src/config/env", () => ({
  env: {
    DATABASE_URL:
      "postgresql://test:test@localhost:5433/worksphere_test",

    DATABASE_POOL_MAX: 10,
    DATABASE_CONNECTION_TIMEOUT_MS: 5000,
    DATABASE_IDLE_TIMEOUT_MS: 30000,
    DATABASE_STATEMENT_TIMEOUT_MS: 5000,
    DATABASE_LOCK_TIMEOUT_MS: 2000,
  },
}));

describe("WorkSphere Database Configuration Tests", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();

    mocks.adapter.mockImplementation(function () {
      return {};
    });

    mocks.client.mockImplementation(function () {
      return {
        $connect: mocks.connect,
        $disconnect: mocks.disconnect,
        $queryRaw: mocks.queryRaw,
      };
    });

    mocks.connect.mockResolvedValue(undefined);
    mocks.disconnect.mockResolvedValue(undefined);
    mocks.queryRaw.mockResolvedValue([{ result: 1 }]);

    vi.spyOn(console, "log").mockImplementation(
      () => {}
    );
  });

  it("should initialize PostgreSQL adapter correctly", async () => {
    await import("../src/config/database");

    expect(mocks.adapter).toHaveBeenCalledWith({
      connectionString:
        "postgresql://test:test@localhost:5433/worksphere_test",

      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      statement_timeout: 5000,
      lock_timeout: 2000,
    });
  });

  it("should initialize a centralized Prisma client", async () => {
    const { prisma } = await import(
      "../src/config/database"
    );

    expect(prisma).toBeDefined();
    expect(mocks.client).toHaveBeenCalledTimes(1);
  });

  it("should connect to the database successfully", async () => {
    const { connectDatabase } = await import(
      "../src/config/database"
    );

    await connectDatabase();

    expect(mocks.connect).toHaveBeenCalledTimes(1);
    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);

    expect(console.log).toHaveBeenCalledWith(
      "PostgreSQL database connected successfully."
    );
  });

  it("should propagate database connection errors", async () => {
    mocks.connect.mockRejectedValue(
      new Error("Connection failed")
    );

    const { connectDatabase } = await import(
      "../src/config/database"
    );

    await expect(connectDatabase()).rejects.toThrow(
      "Connection failed"
    );

    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("should reject startup when connectivity query fails", async () => {
    mocks.queryRaw.mockRejectedValue(
      new Error("Database unavailable")
    );

    const { connectDatabase } = await import(
      "../src/config/database"
    );

    await expect(connectDatabase()).rejects.toThrow(
      "Database unavailable"
    );
  });

  it("should report a healthy database", async () => {
    const { checkDatabaseHealth } = await import(
      "../src/config/database"
    );

    await expect(
      checkDatabaseHealth()
    ).resolves.toBe(true);
  });

  it("should report an unavailable database", async () => {
    mocks.queryRaw.mockRejectedValue(
      new Error("Database unavailable")
    );

    const { checkDatabaseHealth } = await import(
      "../src/config/database"
    );

    await expect(
      checkDatabaseHealth()
    ).resolves.toBe(false);
  });

  it("should report recovery after a database failure", async () => {
    mocks.queryRaw
      .mockRejectedValueOnce(
        new Error("Connection lost")
      )
      .mockResolvedValueOnce([{ result: 1 }]);

    const { checkDatabaseHealth } = await import(
      "../src/config/database"
    );

    await expect(
      checkDatabaseHealth()
    ).resolves.toBe(false);

    await expect(
      checkDatabaseHealth()
    ).resolves.toBe(true);
  });

  it("should disconnect from the database successfully", async () => {
    const { disconnectDatabase } = await import(
      "../src/config/database"
    );

    await disconnectDatabase();

    expect(mocks.disconnect).toHaveBeenCalledTimes(1);

    expect(console.log).toHaveBeenCalledWith(
      "PostgreSQL database disconnected successfully."
    );
  });

  it("should propagate database disconnection errors", async () => {
    mocks.disconnect.mockRejectedValue(
      new Error("Disconnection failed")
    );

    const { disconnectDatabase } = await import(
      "../src/config/database"
    );

    await expect(disconnectDatabase()).rejects.toThrow(
      "Disconnection failed"
    );
  });
});
