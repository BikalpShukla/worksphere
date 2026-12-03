import { randomUUID } from "node:crypto";
import {
  beforeAll,
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type {
  Request,
  Response,
  NextFunction,
} from "express";
vi.mock(
  "../../src/modules/auth/middlewares/auth-rate-limit.middleware",
  () => ({
    authRateLimiter: (
      _req: Request,
      _res: Response,
      next: NextFunction
    ) => next(),
  })
);
import express from "express";
import request from "supertest";
vi.mock(
  "../../src/modules/email/services/email.service",
  () => ({
    sendEmail: vi.fn(),
  })
);
vi.mock(
  "../../src/modules/email/config/email.config",
  () => ({
    isEmailEnabled: vi.fn(),
  })
);
import { prisma } from "../../src/config/database";
import { env } from "../../src/config/env";
import authRoutes from "../../src/modules/auth/routes/auth.routes";
import {
  errorMiddleware,
} from "../../src/middlewares/error.middleware";
import {
  sendEmail,
} from "../../src/modules/email/services/email.service";
import {
  isEmailEnabled,
} from "../../src/modules/email/config/email.config";
import {
  hashEmailVerificationToken,
  generateEmailVerificationToken,
} from "../../src/modules/auth/utils/email-verification-token.util";
import {
  storeEmailVerificationToken,
} from "../../src/modules/auth/repositories/email-verification.repository";
import {
  verifyPassword,
} from "../../src/modules/auth/utils/password.util";
const app = express();
app.use(express.json());
app.use("/api/v1/auth", authRoutes);
app.use(errorMiddleware);
const BASE = "/api/v1/auth";
const prefix = `verification-http-${randomUUID()}`;
const password = "Secure-Test-Password-2026";
let databaseVerified = false;
function makeEmail() {
  return `${prefix}-${randomUUID()}@example.com`;
}
function makeCredentials(token: string) {
  return {
    token,
    name: "Verification HTTP Test",
    password,
  };
}
async function requestToken(email: string) {
  const response = await request(app)
    .post(`${BASE}/request-verification`)
    .set("Origin", env.CORS_ORIGIN)
    .send({ email });
  expect(response.status).toBe(202);
  const calls = vi.mocked(sendEmail).mock.calls;
  const message = calls[calls.length - 1]![0];
  const link = message.text
    .split("\n")
    .find((line) =>
      line.includes("/verify-email#token=")
    );
  expect(link).toBeDefined();
  const url = new URL(link!);
  const token = new URLSearchParams(
    url.hash.slice(1)
  ).get("token");
  expect(token).toMatch(/^[a-f0-9]{64}$/);
  return token!;
}
beforeAll(async () => {
  await prisma.$connect();
  const databases = await prisma.$queryRaw<
    Array<{ database: string }>
  >`SELECT current_database() AS database`;
  if (databases[0]?.database !== "worksphere_test") {
    throw new Error("Unsafe test database");
  }
  databaseVerified = true;
});
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isEmailEnabled)
    .mockReturnValue(true);
  vi.mocked(sendEmail)
    .mockResolvedValue(undefined);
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
describe("Email verification HTTP API", () => {
  it("accepts a verification request", async () => {
    const email = makeEmail();
    const response = await request(app)
      .post(`${BASE}/request-verification`)
      .send({ email });
    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      success: true,
      message:
        "If eligible, a verification email will be sent.",
      data: {
        accepted: true,
      },
    });
    expect(response.headers["cache-control"])
      .toBe("no-store");
    expect(response.headers["set-cookie"])
      .toBeUndefined();
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(
      await prisma.user.count({
        where: { email },
      })
    ).toBe(0);
  });
  it("stores the token hash instead of the raw token", async () => {
    const email = makeEmail();
    const token = await requestToken(email);
    const stored =
      await prisma.emailVerificationToken.findUniqueOrThrow({
        where: { email },
      });
    expect(stored.tokenHash).toBe(
      hashEmailVerificationToken(token)
    );
    expect(stored.tokenHash).not.toBe(token);
  });
  it("creates a verified account through the API", async () => {
    const email = makeEmail();
    const token = await requestToken(email);
    const response = await request(app)
      .post(`${BASE}/verify-email`)
      .send(makeCredentials(token));
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      success: true,
      message:
        "Account verified and created successfully",
      data: {
        verified: true,
        registered: true,
      },
    });
    expect(response.headers["cache-control"])
      .toBe("no-store");
    expect(response.headers["set-cookie"])
      .toBeUndefined();
    const user = await prisma.user.findUniqueOrThrow({
      where: { email },
    });
    expect(user.isPlatformAdmin).toBe(false);
    expect(user.isActive).toBe(true);
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(
      await verifyPassword(password, user.passwordHash)
    ).toBe(true);
  });
  it("rejects reuse of a consumed token", async () => {
    const token = await requestToken(makeEmail());
    const first = await request(app)
      .post(`${BASE}/verify-email`)
      .send(makeCredentials(token));
    const second = await request(app)
      .post(`${BASE}/verify-email`)
      .send(makeCredentials(token));
    expect(first.status).toBe(201);
    expect(second.status).toBe(400);
  });
  it("enforces the resend cooldown", async () => {
    const email = makeEmail();
    await requestToken(email);
    const response = await request(app)
      .post(`${BASE}/resend-verification`)
      .send({ email });
    expect(response.status).toBe(202);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });
  it("rotates a token after the resend cooldown", async () => {
    const email = makeEmail();
    const now = new Date(Date.now() - 61000);
    const old = generateEmailVerificationToken(now);
    expect(
      await storeEmailVerificationToken({
        email,
        tokenHash: old.tokenHash,
        expiresAt: old.expiresAt,
        now,
      })
    ).toBe(true);
    const response = await request(app)
      .post(`${BASE}/resend-verification`)
      .send({ email });
    expect(response.status).toBe(202);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const stored =
      await prisma.emailVerificationToken.findUniqueOrThrow({
        where: { email },
      });
    expect(stored.tokenHash).not.toBe(old.tokenHash);
  });
  it("rejects an invalid email address", async () => {
    const response = await request(app)
      .post(`${BASE}/request-verification`)
      .send({ email: "invalid-email" });
    expect(response.status).toBe(400);
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("rejects a malformed verification token", async () => {
    const response = await request(app)
      .post(`${BASE}/verify-email`)
      .send(makeCredentials("invalid-token"));
    expect(response.status).toBe(400);
  });
  it("rejects an unknown verification token", async () => {
    const token = generateEmailVerificationToken();
    const response = await request(app)
      .post(`${BASE}/verify-email`)
      .send(makeCredentials(token.token));
    expect(response.status).toBe(400);
  });
  it("rejects an expired verification token", async () => {
    const email = makeEmail();
    const now = new Date(Date.now() - 31 * 60000);
    const token = generateEmailVerificationToken(now);
    await storeEmailVerificationToken({
      email,
      tokenHash: token.tokenHash,
      expiresAt: token.expiresAt,
      now,
    });
    const response = await request(app)
      .post(`${BASE}/verify-email`)
      .send(makeCredentials(token.token));
    expect(response.status).toBe(400);
    expect(
      await prisma.user.count({
        where: { email },
      })
    ).toBe(0);
  });
  it("rejects administrator injection", async () => {
    const email = makeEmail();
    const token = await requestToken(email);
    const response = await request(app)
      .post(`${BASE}/verify-email`)
      .send({
        ...makeCredentials(token),
        isPlatformAdmin: true,
      });
    expect(response.status).toBe(400);
    expect(
      await prisma.user.count({
        where: { email },
      })
    ).toBe(0);
  });
  it("rejects email substitution", async () => {
    const token = await requestToken(makeEmail());
    const response = await request(app)
      .post(`${BASE}/verify-email`)
      .send({
        ...makeCredentials(token),
        email: makeEmail(),
      });
    expect(response.status).toBe(400);
  });
  it("rejects unsupported content types", async () => {
    const response = await request(app)
      .post(`${BASE}/request-verification`)
      .set("Content-Type", "text/plain")
      .send("invalid");
    expect(response.status).toBe(415);
  });
  it.each([
    "/request-verification",
    "/resend-verification",
    "/verify-email",
  ])("rejects an untrusted origin on %s", async (path) => {
    const response = await request(app)
      .post(`${BASE}${path}`)
      .set("Origin", "https://untrusted.example.com")
      .send({ email: makeEmail() });
    expect(response.status).toBe(403);
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("returns a sanitized error when SMTP is disabled", async () => {
    vi.mocked(isEmailEnabled).mockReturnValue(false);
    const response = await request(app)
      .post(`${BASE}/request-verification`)
      .send({ email: makeEmail() });
    expect(response.status).toBe(503);
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("returns a generic response despite SMTP delivery failure", async () => {
    vi.mocked(sendEmail).mockRejectedValue(
      new Error("Sensitive SMTP diagnostic")
    );
    const email = makeEmail();
    const response = await request(app)
      .post(`${BASE}/request-verification`)
      .send({ email });
    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      success: true,
      message:
        "If eligible, a verification email will be sent.",
      data: {
        accepted: true,
      },
    });
    expect(JSON.stringify(response.body))
      .not.toContain("Sensitive SMTP diagnostic");
    const retry = await request(app)
      .post(`${BASE}/resend-verification`)
      .send({ email });
    expect(retry.status).toBe(202);
    expect(retry.body).toEqual(response.body);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(
      await prisma.user.count({
        where: { email },
      })
    ).toBe(0);
  });
  it("does not send another email to an existing account", async () => {
    const email = makeEmail();
    const token = await requestToken(email);
    const verified = await request(app)
      .post(`${BASE}/verify-email`)
      .send(makeCredentials(token));
    expect(verified.status).toBe(201);
    vi.mocked(sendEmail).mockClear();
    const response = await request(app)
      .post(`${BASE}/request-verification`)
      .send({ email });
    expect(response.status).toBe(202);
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("allows only one concurrent account creation", async () => {
    const email = makeEmail();
    const token = await requestToken(email);
    const responses = await Promise.all([
      request(app)
        .post(`${BASE}/verify-email`)
        .send(makeCredentials(token)),
      request(app)
        .post(`${BASE}/verify-email`)
        .send(makeCredentials(token)),
    ]);
    expect(
      responses.map((response) => response.status).sort()
    ).toEqual([201, 400]);
    expect(
      await prisma.user.count({
        where: { email },
      })
    ).toBe(1);
  });
});
