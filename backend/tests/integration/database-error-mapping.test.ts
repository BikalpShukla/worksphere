
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from "vitest";

import {
  randomUUID,
  randomInt,
} from "node:crypto";

import { env } from "../../src/config/env";

import {
  mapDatabaseError,
} from "../../src/errors/database-error.mapper";

import {
  prisma,
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

import {
  createTenantFixture,
  withTestTransaction,
} from "./helpers/fixtures.helper";

const transactionOptions = {
  maxWait: 10000,
  timeout: 15000,
};

// ----------------------------------------
// Verify actual database error mapping
// ----------------------------------------

async function expectMappedDatabaseError(
  operation: () => Promise<unknown>,
  expectedPrismaCode: string,
  expectedApplicationCode: string,
  expectedStatusCode: number
): Promise<void> {
  let caughtError: unknown;

  try {
    await operation();
  } catch (error) {
    caughtError = error;
  }

  expect(caughtError).toBeDefined();

  expect(caughtError).toMatchObject({
    code: expectedPrismaCode,
  });

  const mappedError = mapDatabaseError(caughtError);

  expect(mappedError).not.toBeNull();

  expect(mappedError).toMatchObject({
    code: expectedApplicationCode,
    statusCode: expectedStatusCode,
  });
}

// ----------------------------------------
// Database error mapping integration tests
// ----------------------------------------

describe("PostgreSQL Database Error Mapping Integration Tests", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  // ----------------------------------------
  // 1. Unique constraint violation
  // ----------------------------------------

  it("should map an actual duplicate resource error to HTTP 409", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      await expectMappedDatabaseError(
        () =>
          tx.user.create({
            data: {
              name: "Duplicate Test User",
              email: fixture.user.email,
              passwordHash: "integration-test-placeholder",
            },
          }),
        "P2002",
        "DUPLICATE_RESOURCE",
        409
      );
    });
  });

  // ----------------------------------------
  // 2. Foreign key violation
  // ----------------------------------------

  it("should map an actual foreign key violation to HTTP 409", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      await expectMappedDatabaseError(
        () =>
          tx.comment.create({
            data: {
              organizationId: fixture.organization.id,
              taskId: randomUUID(),
              authorMembershipId: fixture.membership.id,
              content: "Invalid task reference",
            },
          }),
        "P2003",
        "FOREIGN_KEY_CONFLICT",
        409
      );
    });
  });

  // ----------------------------------------
  // 3. Resource not found
  // ----------------------------------------

  it("should map an actual missing resource error to HTTP 404", async () => {
    await withTestTransaction(async (tx) => {
      await expectMappedDatabaseError(
        () =>
          tx.task.update({
            where: {
              id: randomUUID(),
            },
            data: {
              title: "Missing Task",
            },
          }),
        "P2025",
        "RESOURCE_NOT_FOUND",
        404
      );
    });
  });

  // ----------------------------------------
  // 4. Raw CHECK constraint violation
  // ----------------------------------------

  it("should map an actual PostgreSQL CHECK constraint violation to HTTP 409", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      await expectMappedDatabaseError(
        () =>
          tx.$executeRaw`
            UPDATE tasks
            SET version = 0
            WHERE id = ${fixture.task.id}::uuid
          `,
        "P2010",
        "DATABASE_CONSTRAINT_VIOLATION",
        409
      );
    });
  });

  // ----------------------------------------
  // 5. Raw unique constraint violation
  // ----------------------------------------

  it("should map a raw PostgreSQL unique violation to HTTP 409", async () => {
    await withTestTransaction(async (tx) => {
      const a = await createTenantFixture(tx);
      const b = await createTenantFixture(tx);

      await expectMappedDatabaseError(
        () =>
          tx.$executeRaw`
            UPDATE users
            SET email = ${a.user.email}
            WHERE id = ${b.user.id}::uuid
          `,
        "P2010",
        "DUPLICATE_RESOURCE",
        409
      );
    });
  });

  // ----------------------------------------
  // 6. Raw foreign key violation
  // ----------------------------------------

  it("should map a raw PostgreSQL foreign key violation to HTTP 409", async () => {
    await withTestTransaction(async (tx) => {
      const fixture = await createTenantFixture(tx);

      const invalidProjectId = randomUUID();

      await expectMappedDatabaseError(
        () =>
          tx.$executeRaw`
            UPDATE tasks
            SET
              "projectId" = ${invalidProjectId}::uuid,
              "milestoneId" = NULL
            WHERE id = ${fixture.task.id}::uuid
          `,
        "P2010",
        "FOREIGN_KEY_CONFLICT",
        409
      );
    });
  });

  // ----------------------------------------
  // 7. Actual statement timeout
  // ----------------------------------------

  it("should map an actual statement timeout to HTTP 503", async () => {
    const sleepSeconds =
      env.DATABASE_STATEMENT_TIMEOUT_MS / 1000 + 3;

    await expectMappedDatabaseError(
      () =>
        prisma.$executeRaw`
          SELECT pg_sleep(
            ${sleepSeconds}::double precision
          )
        `,
      "P2010",
      "DATABASE_STATEMENT_TIMEOUT",
      503
    );
  });

  // ----------------------------------------
  // 8. Actual lock timeout
  // ----------------------------------------

  it("should map an actual lock timeout to HTTP 503", async () => {
    const lockKey = randomInt(1, 2147483647);

    await prisma.$transaction(async (holder) => {
      await holder.$executeRaw`
        SELECT pg_advisory_xact_lock(
          ${lockKey}::bigint
        )
      `;

      await expectMappedDatabaseError(
        () =>
          prisma.$transaction(async (contender) => {
            await contender.$executeRaw`
              SELECT pg_advisory_xact_lock(
                ${lockKey}::bigint
              )
            `;
          }, transactionOptions),
        "P2010",
        "DATABASE_LOCK_TIMEOUT",
        503
      );
    }, transactionOptions);
  });

  // ----------------------------------------
  // 9. Unknown raw database error
  // ----------------------------------------

  it("should not incorrectly map an unsupported raw database error", async () => {
    let caughtError: unknown;

    try {
      await prisma.$queryRaw`
        SELECT 1 / 0
      `;
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toMatchObject({
      code: "P2010",
    });

    expect(
      mapDatabaseError(caughtError)
    ).toBeNull();
  });

  // ----------------------------------------
  // 10. Database recovery
  // ----------------------------------------

  it("should remain usable after database error mapping tests", async () => {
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
});
