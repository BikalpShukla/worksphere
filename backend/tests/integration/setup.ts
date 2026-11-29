
import dotenv from "dotenv";
import path from "node:path";

// Read the dedicated integration environment
const result = dotenv.config({
  path: path.resolve(
    __dirname,
    "../../../.env.test"
  ),
  override: true,
});

if (result.error || !result.parsed) {
  throw new Error(
    "Integration test environment could not be loaded."
  );
}

const databaseUrl = result.parsed.DATABASE_URL;

if (result.parsed.NODE_ENV !== "test") {
  throw new Error(
    "Integration tests require NODE_ENV=test."
  );
}

if (!databaseUrl) {
  throw new Error(
    "Integration DATABASE_URL is required."
  );
}

const parsedUrl = new URL(databaseUrl);

// Reject unsafe database targets
if (
  parsedUrl.protocol !== "postgresql:" ||
  parsedUrl.hostname !== "127.0.0.1" ||
  parsedUrl.port !== "5434" ||
  parsedUrl.pathname !== "/worksphere_test" ||
  parsedUrl.username !== "worksphere_test_user" ||
  parsedUrl.searchParams.get("schema") !== "public"
) {
  throw new Error(
    "Unsafe integration database configuration. Tests blocked."
  );
}

// Enforce test environment
process.env.NODE_ENV = "test";

process.env.DATABASE_URL = databaseUrl;

process.env.ALLOW_DATABASE_SEED = "false";

delete process.env.SEED_PASSWORD;
