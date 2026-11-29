
import {
  prisma,
  connectDatabase,
  disconnectDatabase,
} from "../../../src/config/database";

import { env } from "../../../src/config/env";

export async function connectTestDatabase(): Promise<void> {
  const url = new URL(env.DATABASE_URL);

  if (
    env.NODE_ENV !== "test" ||
    url.protocol !== "postgresql:" ||
    url.hostname !== "127.0.0.1" ||
    url.port !== "5434" ||
    url.pathname !== "/worksphere_test" ||
    url.username !== "worksphere_test_user" ||
    url.searchParams.get("schema") !== "public"
  ) {
    throw new Error(
      "Unsafe integration database target."
    );
  }

  await connectDatabase();

  try {
    const result = await prisma.$queryRaw<
      {
        database_name: string;
        database_user: string;
        schema_name: string;
      }[]
    >`
      SELECT
        current_database()::text AS database_name,
        current_user::text AS database_user,
        current_schema()::text AS schema_name
    `;

    const identity = result[0];

    if (
      identity?.database_name !== "worksphere_test" ||
      identity.database_user !== "worksphere_test_user" ||
      identity.schema_name !== "public"
    ) {
      throw new Error(
        "Unexpected integration database identity."
      );
    }
  } catch (error) {
    await disconnectDatabase();
    throw error;
  }
}

export async function disconnectTestDatabase(): Promise<void> {
  await disconnectDatabase();
}

export { prisma };
