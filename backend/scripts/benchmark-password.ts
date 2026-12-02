import { performance } from "node:perf_hooks";
import os from "node:os";

import {
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
} from "../src/modules/auth/utils/password.util";

import {
  PASSWORD_HASH_CONFIG,
} from "../src/config/password.config";

// ==========================================
// WorkSphere Password Performance Benchmark
// ==========================================

const ITERATIONS = 20;
const CONCURRENT_OPERATIONS = 4;

const TEST_PASSWORD = "WorkSphere-Benchmark@123";

// ==========================================
// Benchmark statistics
// ==========================================

function calculateStats(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);

  const average =
    values.reduce((sum, value) => sum + value, 0) /
    values.length;

  const p95Index =
    Math.ceil(sorted.length * 0.95) - 1;

  return {
    operations: values.length,
    minMs: Number(sorted[0]!.toFixed(2)),
    maxMs: Number(
      sorted[sorted.length - 1]!.toFixed(2)
    ),
    averageMs: Number(average.toFixed(2)),
    p95Ms: Number(sorted[p95Index]!.toFixed(2)),
  };
}

// ==========================================
// Main benchmark
// ==========================================

async function main() {
  console.log(
    "\nWorkSphere Argon2id Performance Benchmark\n"
  );

  // ------------------------------------------
  // 1. System information
  // ------------------------------------------

  console.log("System information:");

  console.table({
    platform: os.platform(),
    architecture: os.arch(),
    cpu: os.cpus()[0]?.model ?? "Unknown",
    logicalCores: os.cpus().length,
    totalMemoryGB: Number(
      (os.totalmem() / 1024 ** 3).toFixed(2)
    ),
    nodeVersion: process.version,
  });

  // ------------------------------------------
  // 2. Hashing configuration
  // ------------------------------------------

  console.log("\nPassword hashing configuration:");

  console.table({
    algorithm: "Argon2id",
    version: PASSWORD_HASH_CONFIG.version,
    memoryCostKiB: PASSWORD_HASH_CONFIG.memoryCost,
    timeCost: PASSWORD_HASH_CONFIG.timeCost,
    parallelism: PASSWORD_HASH_CONFIG.parallelism,
    hashLength: PASSWORD_HASH_CONFIG.hashLength,
  });

  // ------------------------------------------
  // 3. Warm-up and correctness verification
  // ------------------------------------------

  const initialHash = await hashPassword(
    TEST_PASSWORD
  );

  const correctPassword = await verifyPassword(
    TEST_PASSWORD,
    initialHash
  );

  const incorrectPassword = await verifyPassword(
    "incorrect-password",
    initialHash
  );

  const requiresRehash =
    needsPasswordRehash(initialHash);

  if (
    !correctPassword ||
    incorrectPassword ||
    requiresRehash
  ) {
    throw new Error(
      "Password benchmark correctness check failed"
    );
  }

  console.log("\nCorrectness checks passed.");

  // ------------------------------------------
  // 4. Sequential password hashing benchmark
  // ------------------------------------------

  const hashingTimes: number[] = [];

  for (let index = 0; index < ITERATIONS; index++) {
    const start = performance.now();

    await hashPassword(TEST_PASSWORD);

    hashingTimes.push(performance.now() - start);
  }

  console.log("\nSequential password hashing:");

  console.table(calculateStats(hashingTimes));

  // ------------------------------------------
  // 5. Sequential verification benchmark
  // ------------------------------------------

  const verificationTimes: number[] = [];

  for (let index = 0; index < ITERATIONS; index++) {
    const start = performance.now();

    const verified = await verifyPassword(
      TEST_PASSWORD,
      initialHash
    );

    if (!verified) {
      throw new Error(
        "Password verification benchmark failed"
      );
    }

    verificationTimes.push(
      performance.now() - start
    );
  }

  console.log("\nSequential password verification:");

  console.table(
    calculateStats(verificationTimes)
  );

  // ------------------------------------------
  // 6. Incorrect password benchmark
  // ------------------------------------------

  const incorrectPasswordTimes: number[] = [];

  for (let index = 0; index < ITERATIONS; index++) {
    const start = performance.now();

    const verified = await verifyPassword(
      "incorrect-password",
      initialHash
    );

    if (verified) {
      throw new Error(
        "Incorrect password was unexpectedly accepted"
      );
    }

    incorrectPasswordTimes.push(
      performance.now() - start
    );
  }

  console.log("\nIncorrect password verification:");

  console.table(
    calculateStats(incorrectPasswordTimes)
  );

  // ------------------------------------------
  // 7. Concurrent hashing benchmark
  // ------------------------------------------

  const concurrentStart = performance.now();

  const concurrentHashes = await Promise.all(
    Array.from(
      { length: CONCURRENT_OPERATIONS },
      () => hashPassword(TEST_PASSWORD)
    )
  );

  const concurrentDuration =
    performance.now() - concurrentStart;

  const uniqueHashes =
    new Set(concurrentHashes).size ===
    CONCURRENT_OPERATIONS;

  if (!uniqueHashes) {
    throw new Error(
      "Concurrent password hashes are not unique"
    );
  }

  console.log("\nConcurrent password hashing:");

  console.table({
    operations: CONCURRENT_OPERATIONS,
    totalDurationMs: Number(
      concurrentDuration.toFixed(2)
    ),
    operationsPerSecond: Number(
      (
        CONCURRENT_OPERATIONS /
        (concurrentDuration / 1000)
      ).toFixed(2)
    ),
    uniqueHashes,
    nominalArgon2MemoryMiB:
      (PASSWORD_HASH_CONFIG.memoryCost *
        CONCURRENT_OPERATIONS) /
      1024,
  });

  console.log(
    "\nPassword benchmark completed successfully.\n"
  );
}

main().catch(() => {
  console.error("Password benchmark failed.");

  process.exitCode = 1;
});