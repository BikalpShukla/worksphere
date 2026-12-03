import { randomUUID } from "node:crypto";
import {
  beforeAll,
  afterAll,
  describe,
  expect,
  it,
} from "vitest";
import express from "express";
import request from "supertest";
import { prisma } from "../../src/config/database";
import { env } from "../../src/config/env";
import authRoutes from "../../src/modules/auth/routes/auth.routes";
import {
  errorMiddleware,
} from "../../src/middlewares/error.middleware";
const app = express();
app.use(express.json());
app.use("/api/v1/auth", authRoutes);
app.use(errorMiddleware);
const prefix = `registration-cutover-${randomUUID()}`;
const endpoint = "/api/v1/auth/register";
let databaseVerified = false;
function makeInput() {
  return {
    name: "Registration Security Test",
    email: `${prefix}-${randomUUID()}@example.com`,
    password: "Secure-Test-Password-2026",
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
});
afterAll(async () => {
  try {
    if (databaseVerified) {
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
describe("Secure registration cutover", () => {
  it("rejects direct unverified account creation", async () => {
    const input = makeInput();
    const response = await request(app)
      .post(endpoint)
      .set("Origin", env.CORS_ORIGIN)
      .send(input);
    expect(response.status).toBe(410);
    expect(JSON.stringify(response.body))
      .toContain("EMAIL_VERIFICATION_REQUIRED");
    expect(
      await prisma.user.count({
        where: { email: input.email },
      })
    ).toBe(0);
  });
  it("does not issue authentication cookies", async () => {
    const response = await request(app)
      .post(endpoint)
      .send(makeInput());
    expect(response.status).toBe(410);
    expect(response.headers["set-cookie"])
      .toBeUndefined();
  });
  it("prevents caching of registration responses", async () => {
    const response = await request(app)
      .post(endpoint)
      .send(makeInput());
    expect(response.status).toBe(410);
    expect(response.headers["cache-control"])
      .toBe("no-store");
  });
  it("rejects administrator injection without creating an account", async () => {
    const input = makeInput();
    const response = await request(app)
      .post(endpoint)
      .send({
        ...input,
        isPlatformAdmin: true,
      });
    expect(response.status).toBe(410);
    expect(
      await prisma.user.count({
        where: { email: input.email },
      })
    ).toBe(0);
  });
  it("rejects attempts to bypass email verification", async () => {
    const input = makeInput();
    const response = await request(app)
      .post(endpoint)
      .send({
        ...input,
        emailVerifiedAt: new Date().toISOString(),
        isActive: true,
      });
    expect(response.status).toBe(410);
    expect(
      await prisma.user.count({
        where: { email: input.email },
      })
    ).toBe(0);
  });
  it("rejects unsupported content types", async () => {
    const response = await request(app)
      .post(endpoint)
      .set("Content-Type", "text/plain")
      .send("invalid");
    expect(response.status).toBe(415);
  });
  it("preserves origin protection", async () => {
    const response = await request(app)
      .post(endpoint)
      .set("Origin", "https://untrusted.example.com")
      .send(makeInput());
    expect(response.status).toBe(403);
  });
  it("does not create accounts during concurrent bypass attempts", async () => {
    const input = makeInput();
    const responses = await Promise.all([
      request(app).post(endpoint).send(input),
      request(app).post(endpoint).send(input),
    ]);
    expect(
      responses.map((response) => response.status)
    ).toEqual([410, 410]);
    expect(
      await prisma.user.count({
        where: { email: input.email },
      })
    ).toBe(0);
  });
});
