import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import { randomInt } from "node:crypto";
import { performance } from "node:perf_hooks";

import { env } from "../../src/config/env";

import {
  checkDatabaseHealth,
} from "../../src/config/database";

import {
  prisma,
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

const transactionOptions = {
  maxWait: 10000,
  timeout: 15000,
};

// ----------------------------------------
// PostgreSQL error verification helper
// ----------------------------------------

async function expectPostgresError(
  operation: () => Promise<unknown>,
  sqlState: string,
  expectedMessage: string
): Promise<void> {
  let caughtError: unknown;

  try {
    await operation();
  } catch (error) {
    caughtError = error;
  }

  expect(caughtError).toBeDefined();

  expect(caughtError).toMatchObject({
    code: "P2010",
  });

  const errorDetails = JSON.stringify(caughtError);

  const message =
    caughtError instanceof Error
      ? caughtError.message
      : String(caughtError);

  const details = `${message} ${errorDetails}`;

  expect(details).toContain(sqlState);

  expect(details.toLowerCase()).toContain(
    expectedMessage.toLowerCase()
  );
}

// ----------------------------------------
// Database timeout integration tests
// ----------------------------------------

describe("PostgreSQL Database Timeout Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ----------------------------------------
  // 1. Statement timeout configuration
  // ----------------------------------------

  it("should apply the configured PostgreSQL statement timeout", async () => {
    const result = await prisma.$queryRaw<
      { timeout_ms: number }[]
    >`
      SELECT setting::int AS timeout_ms
      FROM pg_settings
      WHERE name = 'statement_timeout'
    `;

    expect(result).toHaveLength(1);

    expect(result[0]?.timeout_ms).toBe(
      env.DATABASE_STATEMENT_TIMEOUT_MS
    );
  });

  // ----------------------------------------
  // 2. Lock timeout configuration
  // ----------------------------------------

  it("should apply the configured PostgreSQL lock timeout", async () => {
    const result = await prisma.$queryRaw<
      { timeout_ms: number }[]
    >`
      SELECT setting::int AS timeout_ms
      FROM pg_settings
      WHERE name = 'lock_timeout'
    `;

    expect(result).toHaveLength(1);

    expect(result[0]?.timeout_ms).toBe(
      env.DATABASE_LOCK_TIMEOUT_MS
    );
  });

  // ----------------------------------------
  // 3. Normal query execution
  // ----------------------------------------

  it("should execute queries within the configured statement timeout", async () => {
    const result = await prisma.$queryRaw<
      { value: number }[]
    >`
      SELECT 1::int AS value
    `;

    expect(result).toEqual([
      {
        value: 1,
      },
    ]);
  });

  // ----------------------------------------
  // 4. Actual statement timeout
  // ----------------------------------------

  it("should cancel a query that exceeds the statement timeout", async () => {
    const sleepSeconds =
      env.DATABASE_STATEMENT_TIMEOUT_MS / 1000 + 3;

    const startedAt = performance.now();

    await expectPostgresError(
      () =>
        prisma.$executeRaw`
          SELECT pg_sleep(
            ${sleepSeconds}::double precision
          )
        `,
      "57014",
      "statement timeout"
    );

    const elapsed = performance.now() - startedAt;

    expect(elapsed).toBeGreaterThanOrEqual(
      env.DATABASE_STATEMENT_TIMEOUT_MS - 250
    );

    expect(elapsed).toBeLessThan(
      sleepSeconds * 1000 + 2000
    );

    console.log(
      `Statement timeout verified in ${Math.round(elapsed)} ms`
    );
  });

  // ----------------------------------------
  // 5. Recovery after statement timeout
  // ----------------------------------------

  it("should remain usable after a statement timeout", async () => {
    const sleepSeconds =
      env.DATABASE_STATEMENT_TIMEOUT_MS / 1000 + 3;

    await expectPostgresError(
      () =>
        prisma.$executeRaw`
          SELECT pg_sleep(
            ${sleepSeconds}::double precision
          )
        `,
      "57014",
      "statement timeout"
    );

    const result = await prisma.$queryRaw<
      { value: number }[]
    >`
      SELECT 1::int AS value
    `;

    expect(result[0]?.value).toBe(1);

    expect(await checkDatabaseHealth()).toBe(true);
  });

  // ----------------------------------------
  // 6. Actual PostgreSQL lock contention
  // ----------------------------------------

  it("should cancel a competing transaction when the lock timeout is exceeded", async () => {
    const lockKey = randomInt(1, 2147483647);

    await prisma.$transaction(async (holder) => {
      // Acquire a transaction-level advisory lock.
      await holder.$executeRaw`
        SELECT pg_advisory_xact_lock(
          ${lockKey}::bigint
        )
      `;

      const startedAt = performance.now();

      // A separate transaction attempts to acquire
      // the same lock while the first holds it.
      await expectPostgresError(
        () =>
          prisma.$transaction(async (contender) => {
            await contender.$executeRaw`
              SELECT pg_advisory_xact_lock(
                ${lockKey}::bigint
              )
            `;
          }, transactionOptions),
        "55P03",
        "lock timeout"
      );

      const elapsed = performance.now() - startedAt;

      expect(elapsed).toBeGreaterThanOrEqual(
        env.DATABASE_LOCK_TIMEOUT_MS - 250
      );

      console.log(
        `Lock timeout verified in ${Math.round(elapsed)} ms`
      );

      // The holder transaction remains valid.
      const result = await holder.$queryRaw<
        { value: number }[]
      >`
        SELECT 1::int AS value
      `;

      expect(result[0]?.value).toBe(1);
    }, transactionOptions);
  });

  // ----------------------------------------
  // 7. Automatic lock release after commit
  // ----------------------------------------

  it("should release transaction-level advisory locks after commit", async () => {
    const lockKey = randomInt(1, 2147483647);

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(
          ${lockKey}::bigint
        )
      `;
    }, transactionOptions);

    const acquired = await prisma.$transaction(
      async (tx) => {
        const result = await tx.$queryRaw<
          { acquired: boolean }[]
        >`
          SELECT pg_try_advisory_xact_lock(
            ${lockKey}::bigint
          ) AS acquired
        `;

        return result[0]?.acquired;
      },
      transactionOptions
    );

    expect(acquired).toBe(true);
  });

  // ----------------------------------------
  // 8. Automatic lock release after rollback
  // ----------------------------------------

  it("should release transaction-level advisory locks after rollback", async () => {
    const lockKey = randomInt(1, 2147483647);

    const expectedError = new Error(
      "Intentional lock transaction rollback"
    );

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          SELECT pg_advisory_xact_lock(
            ${lockKey}::bigint
          )
        `;

        throw expectedError;
      }, transactionOptions)
    ).rejects.toBe(expectedError);

    const acquired = await prisma.$transaction(
      async (tx) => {
        const result = await tx.$queryRaw<
          { acquired: boolean }[]
        >`
          SELECT pg_try_advisory_xact_lock(
            ${lockKey}::bigint
          ) AS acquired
        `;

        return result[0]?.acquired;
      },
      transactionOptions
    );

    expect(acquired).toBe(true);
  });

  // ----------------------------------------
  // 9. Recovery after lock timeout
  // ----------------------------------------

  it("should allow successful transactions after a lock timeout", async () => {
    const lockKey = randomInt(1, 2147483647);

    await prisma.$transaction(async (holder) => {
      await holder.$executeRaw`
        SELECT pg_advisory_xact_lock(
          ${lockKey}::bigint
        )
      `;

      await expectPostgresError(
        () =>
          prisma.$transaction(async (contender) => {
            await contender.$executeRaw`
              SELECT pg_advisory_xact_lock(
                ${lockKey}::bigint
              )
            `;
          }, transactionOptions),
        "55P03",
        "lock timeout"
      );
    }, transactionOptions);

    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`
          SELECT pg_advisory_xact_lock(
            ${lockKey}::bigint
          )
        `;

        return tx.$queryRaw<
          { value: number }[]
        >`
          SELECT 1::int AS value
        `;
      },
      transactionOptions
    );

    expect(result[0]?.value).toBe(1);

    expect(await checkDatabaseHealth()).toBe(true);
  });

  // ----------------------------------------
  // 10. Final database health verification
  // ----------------------------------------

  it("should report a healthy database after timeout and lock contention tests", async () => {
    const healthy = await checkDatabaseHealth();

    expect(healthy).toBe(true);
  });
});