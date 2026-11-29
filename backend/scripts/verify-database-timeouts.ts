import {
  prisma,
  connectDatabase,
  disconnectDatabase,
  checkDatabaseHealth,
} from "../src/config/database";

import { env } from "../src/config/env";

async function main(): Promise<void> {
  try {
    await connectDatabase();

    // Verify actual PostgreSQL session configuration
    const settings = await prisma.$queryRaw<
      {
        statement_timeout_ms: number;
        lock_timeout_ms: number;
      }[]
    >`
      SELECT
        (
          SELECT setting::int
          FROM pg_settings
          WHERE name = 'statement_timeout'
        ) AS statement_timeout_ms,
        (
          SELECT setting::int
          FROM pg_settings
          WHERE name = 'lock_timeout'
        ) AS lock_timeout_ms
    `;

    console.log("\nDatabase timeout settings:");
    console.table(settings);

    const config = settings[0];

    if (
      !config ||
      config.statement_timeout_ms !==
        env.DATABASE_STATEMENT_TIMEOUT_MS ||
      config.lock_timeout_ms !==
        env.DATABASE_LOCK_TIMEOUT_MS
    ) {
      throw new Error(
        "Database timeout configuration mismatch"
      );
    }

    console.log("PASS: Database timeout settings verified.");

    // Verify actual slow query cancellation
    console.log("\nStarting slow query cancellation test...");

    const start = Date.now();

    try {
      await prisma.$executeRaw`SELECT pg_sleep(10)`;

      console.error("FAIL: Slow query was not cancelled.");
      process.exitCode = 1;
    } catch (error) {
      const elapsed = Date.now() - start;

      const message =
        error instanceof Error ? error.message : "";

      console.log("Query rejected after:", elapsed, "ms");

      if (
        message.includes("57014") ||
        message.includes(
          "canceling statement due to statement timeout"
        )
      ) {
        console.log(
          "PASS: PostgreSQL statement timeout enforced."
        );
      } else {
        console.error(
          "FAIL: Expected statement timeout was not confirmed."
        );

        process.exitCode = 1;
      }
    }

    // Verify database remains healthy after cancellation
    const healthy = await checkDatabaseHealth();

    console.log("\nDatabase healthy after cancellation:", healthy);

    if (!healthy) {
      process.exitCode = 1;
    }
  } finally {
    await disconnectDatabase();
  }
}

main().catch(() => {
  console.error("Database timeout verification failed.");
  process.exitCode = 1;
});
