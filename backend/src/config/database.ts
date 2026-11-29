
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { env } from "./env";

// PostgreSQL connection adapter
const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,

  // Connection pool configuration
  max: env.DATABASE_POOL_MAX,

  connectionTimeoutMillis:
    env.DATABASE_CONNECTION_TIMEOUT_MS,

  idleTimeoutMillis:
    env.DATABASE_IDLE_TIMEOUT_MS,

  // Server-side SQL execution timeout
  statement_timeout:
    env.DATABASE_STATEMENT_TIMEOUT_MS,

  // Database lock waiting timeout
  lock_timeout:
    env.DATABASE_LOCK_TIMEOUT_MS,
});

// Centralized Prisma Client
export const prisma = new PrismaClient({
  adapter,
});

// Establish database connectivity
export async function connectDatabase(): Promise<void> {
  await prisma.$connect();

  await prisma.$queryRaw`SELECT 1`;

  console.log(
    "PostgreSQL database connected successfully."
  );
}

// Check database availability
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;

    return true;
  } catch {
    return false;
  }
}

// Release database connections
export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();

  console.log(
    "PostgreSQL database disconnected successfully."
  );
}
