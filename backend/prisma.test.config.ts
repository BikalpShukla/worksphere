
import dotenv from "dotenv";
import path from "node:path";
import { defineConfig } from "prisma/config";

// Load only the dedicated integration environment
const result = dotenv.config({
  path: path.resolve(__dirname, "../.env.test"),
  override: true,
});

if (result.error || !result.parsed) {
  throw new Error(
    "Integration test environment file could not be loaded."
  );
}

const databaseUrl = result.parsed.DATABASE_URL;

if (result.parsed.NODE_ENV !== "test") {
  throw new Error(
    "Integration migrations require NODE_ENV=test."
  );
}

if (!databaseUrl) {
  throw new Error(
    "Integration test DATABASE_URL is required."
  );
}

const parsedUrl = new URL(databaseUrl);

// Prevent migrations against development or production
if (
  parsedUrl.protocol !== "postgresql:" ||
  parsedUrl.hostname !== "127.0.0.1" ||
  parsedUrl.port !== "5434" ||
  parsedUrl.pathname !== "/worksphere_test" ||
  parsedUrl.username !== "worksphere_test_user" ||
  parsedUrl.searchParams.get("schema") !== "public"
) {
  throw new Error(
    "Unsafe integration database configuration. Migration blocked."
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",
  },

  datasource: {
    url: databaseUrl,
  },
});
