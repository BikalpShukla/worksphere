import dotenv from "dotenv";
import path from "node:path";
import argon2 from "argon2";

dotenv.config({
  path: path.resolve(process.cwd(), "../.env"),
});

const SEED_EMAILS = [
  "admin@worksphere.example",
  "owner@seed-alpha.example",
  "manager@seed-alpha.example",
  "member@seed-alpha.example",
  "auditor@seed-alpha.example",
  "owner@seed-beta.example",
  "manager@seed-beta.example",
  "member@seed-beta.example",
  "auditor@seed-beta.example",
];

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const password = process.env.SEED_PASSWORD;

  if (process.env.NODE_ENV !== "development") {
    throw new Error(
      "Password reset is allowed only in development."
    );
  }

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing.");
  }

  const url = new URL(databaseUrl);

  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.port !== "5433" ||
    url.pathname !== "/worksphere" ||
    url.username !== "worksphere_user"
  ) {
    throw new Error(
      "Password reset requires the local development database."
    );
  }

  if (!password || password.length < 12) {
    throw new Error(
      "SEED_PASSWORD must contain at least 12 characters."
    );
  }

  const { prisma } = await import(
  "../src/config/database.js"
);
  try {
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
      hashLength: 32,
    });

    const result = await prisma.$transaction(
      async (tx) => {
        const users = await tx.user.findMany({
          where: {
            email: {
              in: SEED_EMAILS,
            },
          },
          select: {
            id: true,
          },
        });

        if (users.length !== SEED_EMAILS.length) {
          throw new Error(
            "Expected exactly 9 seed users."
          );
        }

        const userIds = users
          .map((user) => user.id)
          .sort();

        for (const userId of userIds) {
          await tx.$queryRaw`
            SELECT id
            FROM users
            WHERE id = ${userId}::uuid
            FOR UPDATE
          `;
        }

        const updatedUsers = await tx.user.updateMany({
          where: {
            id: {
              in: userIds,
            },
          },
          data: {
            passwordHash,
          },
        });

        if (updatedUsers.count !== SEED_EMAILS.length) {
          throw new Error(
            "Unexpected number of updated users."
          );
        }

        const revokedTokens =
          await tx.refreshToken.updateMany({
            where: {
              userId: {
                in: userIds,
              },
              revokedAt: null,
            },
            data: {
              revokedAt: new Date(),
              revocationReason: "PASSWORD_CHANGED",
            },
          });

        return {
          updatedUsers: updatedUsers.count,
          revokedTokens: revokedTokens.count,
        };
      },
      {
        maxWait: 5000,
        timeout: 10000,
      }
    );

    console.log(
      "Seed passwords reset successfully."
    );

    console.log(
      `Updated users: ${result.updatedUsers}`
    );

    console.log(
      `Revoked refresh tokens: ${result.revokedTokens}`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => {
  console.error(
    "Seed password reset failed. Check development configuration."
  );

  process.exitCode = 1;
});