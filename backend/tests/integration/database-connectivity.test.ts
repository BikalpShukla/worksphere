
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import {
  prisma,
  connectDatabase,
  disconnectDatabase,
  checkDatabaseHealth,
} from "../../src/config/database";

import { env } from "../../src/config/env";

describe("PostgreSQL Connectivity Integration Tests", () => {
  beforeAll(async () => {
    await connectDatabase();

    // Verify actual database identity before testing
    const result = await prisma.$queryRaw<
      {
        database_name: string;
        database_user: string;
      }[]
    >`
      SELECT
        current_database()::text AS database_name,
        current_user::text AS database_user
    `;

    if (
      result[0]?.database_name !== "worksphere_test" ||
      result[0]?.database_user !== "worksphere_test_user"
    ) {
      throw new Error(
        "Unexpected database identity. Integration tests blocked."
      );
    }
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it("should run in the test environment", () => {
    expect(env.NODE_ENV).toBe("test");
  });

  it("should connect to the dedicated test database", async () => {
    const result = await prisma.$queryRaw<
      { database_name: string }[]
    >`
      SELECT current_database()::text AS database_name
    `;

    expect(result[0]?.database_name).toBe(
      "worksphere_test"
    );
  });

  it("should connect using the dedicated test database user", async () => {
    const result = await prisma.$queryRaw<
      { database_user: string }[]
    >`
      SELECT current_user::text AS database_user
    `;

    expect(result[0]?.database_user).toBe(
      "worksphere_test_user"
    );
  });

  it("should execute a real PostgreSQL query", async () => {
    const result = await prisma.$queryRaw<
      { value: number }[]
    >`
      SELECT 1 AS value
    `;

    expect(result[0]?.value).toBe(1);
  });

  it("should report a healthy database connection", async () => {
    const healthy = await checkDatabaseHealth();

    expect(healthy).toBe(true);
  });

  it("should use PostgreSQL version 16", async () => {
    const result = await prisma.$queryRaw<
      { version: string }[]
    >`
      SELECT version() AS version
    `;

    expect(result[0]?.version).toContain(
      "PostgreSQL 16."
    );
  });

  it("should contain all application tables", async () => {
    const result = await prisma.$queryRaw<
      { table_count: number }[]
    >`
      SELECT COUNT(*)::int AS table_count
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
        AND table_name <> '_prisma_migrations'
    `;

    expect(result[0]?.table_count).toBe(20);
  });

  it("should contain the initial applied migration", async () => {
    const result = await prisma.$queryRaw<
      { migration_name: string }[]
    >`
      SELECT migration_name
      FROM "_prisma_migrations"
      WHERE finished_at IS NOT NULL
        AND rolled_back_at IS NULL
    `;

    expect(
      result.map((migration) => migration.migration_name)
    ).toContain(
      "20261129113245_initial_schema"
    );
  });

  it("should enforce the configured statement timeout", async () => {
    const result = await prisma.$queryRaw<
      { timeout_ms: number }[]
    >`
      SELECT setting::int AS timeout_ms
      FROM pg_settings
      WHERE name = 'statement_timeout'
    `;

    expect(result[0]?.timeout_ms).toBe(
      env.DATABASE_STATEMENT_TIMEOUT_MS
    );
  });

  it("should enforce the configured lock timeout", async () => {
    const result = await prisma.$queryRaw<
      { timeout_ms: number }[]
    >`
      SELECT setting::int AS timeout_ms
      FROM pg_settings
      WHERE name = 'lock_timeout'
    `;

    expect(result[0]?.timeout_ms).toBe(
      env.DATABASE_LOCK_TIMEOUT_MS
    );
  });
});
