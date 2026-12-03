import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";
import { prisma } from "../../src/config/database";
import {
  storeEmailVerificationToken,
  findValidEmailVerificationToken,
  completeEmailVerification,
  invalidateEmailVerificationToken,
} from "../../src/modules/auth/repositories/email-verification.repository";
import {
  generateEmailVerificationToken,
} from "../../src/modules/auth/utils/email-verification-token.util";
import {
  hashPassword,
  verifyPassword,
} from "../../src/modules/auth/utils/password.util";
const prefix = `verification-test-${randomUUID()}`;
const password = "Secure-Test-Password-2026";
let passwordHash: string;
let databaseVerified = false;
function makeEmail() {
  return `${prefix}-${randomUUID()}@example.com`;
}
async function createToken(
  email = makeEmail(),
  now = new Date()
) {
  const token = generateEmailVerificationToken(now);
  const stored = await storeEmailVerificationToken({
    email,
    tokenHash: token.tokenHash,
    expiresAt: token.expiresAt,
    now,
  });
  expect(stored).toBe(true);
  return {
    email,
    ...token,
  };
}
beforeAll(async () => {
  await prisma.$connect();
  const rows = await prisma.$queryRaw<
    Array<{ database: string }>
  >`SELECT current_database() AS database`;
  if (rows[0]?.database !== "worksphere_test") {
    throw new Error("Unsafe test database");
  }
  databaseVerified = true;
  passwordHash = await hashPassword(password);
});
afterAll(async () => {
  try {
    if (databaseVerified) {
      await prisma.emailVerificationToken.deleteMany({
        where: {
          email: { startsWith: prefix },
        },
      });
      await prisma.user.deleteMany({
        where: {
          email: { startsWith: prefix },
        },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});
describe("Email verification database integration", () => {
  it("stores only the hashed token", async () => {
    const token = await createToken();
    const row =
      await prisma.emailVerificationToken.findUnique({
        where: { email: token.email },
      });
    expect(row?.tokenHash).toBe(token.tokenHash);
    expect(row?.tokenHash).not.toBe(token.token);
    expect(row?.consumedAt).toBeNull();
  });
  it("finds a valid token", async () => {
    const token = await createToken();
    const found =
      await findValidEmailVerificationToken(
        token.tokenHash
      );
    expect(found?.email).toBe(token.email);
  });
  it("rejects an unknown token", async () => {
    const token = generateEmailVerificationToken();
    expect(
      await findValidEmailVerificationToken(
        token.tokenHash
      )
    ).toBeNull();
  });
  it("rejects an expired token", async () => {
    const token = await createToken(
      makeEmail(),
      new Date(Date.now() - 31 * 60 * 1000)
    );
    expect(
      await findValidEmailVerificationToken(
        token.tokenHash
      )
    ).toBeNull();
  });
  it("enforces the resend cooldown", async () => {
    const first = await createToken();
    const second = generateEmailVerificationToken();
    expect(
      await storeEmailVerificationToken({
        email: first.email,
        tokenHash: second.tokenHash,
        expiresAt: second.expiresAt,
        now: new Date(),
      })
    ).toBe(false);
    expect(
      await findValidEmailVerificationToken(
        first.tokenHash
      )
    ).not.toBeNull();
  });
  it("rotates the token after the cooldown", async () => {
    const first = await createToken(
      makeEmail(),
      new Date(Date.now() - 61 * 1000)
    );
    const now = new Date();
    const second = generateEmailVerificationToken(now);
    expect(
      await storeEmailVerificationToken({
        email: first.email,
        tokenHash: second.tokenHash,
        expiresAt: second.expiresAt,
        now,
      })
    ).toBe(true);
    expect(
      await findValidEmailVerificationToken(
        first.tokenHash
      )
    ).toBeNull();
    expect(
      await findValidEmailVerificationToken(
        second.tokenHash
      )
    ).not.toBeNull();
  });
  it("creates a verified non-admin account", async () => {
    const token = await createToken();
    expect(
      await completeEmailVerification({
        tokenHash: token.tokenHash,
        name: "Verified Test User",
        passwordHash,
      })
    ).toBe(true);
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: token.email },
    });
    expect(user.name).toBe("Verified Test User");
    expect(user.isPlatformAdmin).toBe(false);
    expect(user.isActive).toBe(true);
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(
      await verifyPassword(password, user.passwordHash)
    ).toBe(true);
  });
  it("prevents token reuse", async () => {
    const token = await createToken();
    const input = {
      tokenHash: token.tokenHash,
      name: "Test User",
      passwordHash,
    };
    expect(
      await completeEmailVerification(input)
    ).toBe(true);
    expect(
      await completeEmailVerification(input)
    ).toBe(false);
    expect(
      await findValidEmailVerificationToken(
        token.tokenHash
      )
    ).toBeNull();
    expect(
      await prisma.user.count({
        where: { email: token.email },
      })
    ).toBe(1);
  });
  it("prevents concurrent token consumption", async () => {
    const token = await createToken();
    const input = {
      tokenHash: token.tokenHash,
      name: "Concurrent Test User",
      passwordHash,
    };
    const results = await Promise.all([
      completeEmailVerification(input),
      completeEmailVerification(input),
    ]);
    expect(
      results.filter((result) => result)
    ).toHaveLength(1);
    expect(
      await prisma.user.count({
        where: { email: token.email },
      })
    ).toBe(1);
  });
  it("does not activate an expired token", async () => {
    const token = await createToken(
      makeEmail(),
      new Date(Date.now() - 31 * 60 * 1000)
    );
    expect(
      await completeEmailVerification({
        tokenHash: token.tokenHash,
        name: "Expired Test User",
        passwordHash,
      })
    ).toBe(false);
    expect(
      await prisma.user.count({
        where: { email: token.email },
      })
    ).toBe(0);
  });
  it("does not overwrite an existing account", async () => {
    const token = await createToken();
    const original = await prisma.user.create({
      data: {
        email: token.email,
        name: "Original User",
        passwordHash,
        isPlatformAdmin: false,
        isActive: true,
        emailVerifiedAt: new Date(),
      },
    });
    expect(
      await completeEmailVerification({
        tokenHash: token.tokenHash,
        name: "Replacement User",
        passwordHash: "replacement-hash",
      })
    ).toBe(false);
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: token.email },
    });
    expect(user.id).toBe(original.id);
    expect(user.name).toBe(original.name);
    expect(user.passwordHash).toBe(original.passwordHash);
  });
  it("invalidates a matching unconsumed token", async () => {
    const token = await createToken();
    await invalidateEmailVerificationToken(
      token.email,
      token.tokenHash
    );
    expect(
      await findValidEmailVerificationToken(
        token.tokenHash
      )
    ).toBeNull();
  });
  it("prevents concurrent duplicate token creation", async () => {
    const email = makeEmail();
    const now = new Date();
    const first = generateEmailVerificationToken(now);
    const second = generateEmailVerificationToken(now);
    const results = await Promise.all([
      storeEmailVerificationToken({
        email,
        tokenHash: first.tokenHash,
        expiresAt: first.expiresAt,
        now,
      }),
      storeEmailVerificationToken({
        email,
        tokenHash: second.tokenHash,
        expiresAt: second.expiresAt,
        now,
      }),
    ]);
    expect(
      results.filter((result) => result)
    ).toHaveLength(1);
    expect(
      await prisma.emailVerificationToken.count({
        where: { email },
      })
    ).toBe(1);
  });
});
