import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
vi.mock("../src/config/database", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
  },
}));
vi.mock("../src/config/env", () => ({
  env: {
    CORS_ORIGIN: "http://localhost:3000",
  },
}));
vi.mock(
  "../src/modules/email/services/email.service",
  () => ({
    sendEmail: vi.fn(),
  })
);
vi.mock(
  "../src/modules/email/config/email.config",
  () => ({
    isEmailEnabled: vi.fn(),
  })
);
vi.mock(
  "../src/modules/auth/repositories/email-verification.repository",
  () => ({
    storeEmailVerificationToken: vi.fn(),
    findValidEmailVerificationToken: vi.fn(),
    completeEmailVerification: vi.fn(),
  })
);
vi.mock(
  "../src/modules/auth/utils/password.util",
  () => ({
    hashPassword: vi.fn(),
  })
);
import { prisma } from "../src/config/database";
import {
  sendEmail,
} from "../src/modules/email/services/email.service";
import {
  isEmailEnabled,
} from "../src/modules/email/config/email.config";
import {
  storeEmailVerificationToken,
  findValidEmailVerificationToken,
  completeEmailVerification,
} from "../src/modules/auth/repositories/email-verification.repository";
import {
  hashPassword,
} from "../src/modules/auth/utils/password.util";
import {
  hashEmailVerificationToken,
} from "../src/modules/auth/utils/email-verification-token.util";
import {
  requestEmailVerification,
  verifyEmail,
} from "../src/modules/auth/services/email-verification.service";
const email = "test@example.com";
const input = {
  token: "a".repeat(64),
  name: "Test User",
  password: "Secure-Test-Password-2026",
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isEmailEnabled).mockReturnValue(true);
  vi.mocked(prisma.user.findUnique)
    .mockResolvedValue(null);
  vi.mocked(storeEmailVerificationToken)
    .mockResolvedValue(true);
  vi.mocked(sendEmail)
    .mockResolvedValue(undefined);
  vi.mocked(hashPassword)
    .mockResolvedValue("mock-password-hash");
  vi.mocked(findValidEmailVerificationToken)
    .mockResolvedValue({
      id: "test-token-id",
      email,
      tokenHash: hashEmailVerificationToken(input.token),
      expiresAt: new Date(Date.now() + 60000),
    });
  vi.mocked(completeEmailVerification)
    .mockResolvedValue(true);
});
describe("Email verification request service", () => {
  it("sends a verification email", async () => {
    await requestEmailVerification({ email });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: email,
        subject: "Verify your WorkSphere email address",
        messageId: expect.any(String),
      })
    );
  });
  it("uses a URL fragment and stores only its hash", async () => {
    await requestEmailVerification({ email });
    const message = vi.mocked(sendEmail).mock.calls[0]![0];
    const link = message.text
      .split("\n")
      .find((line) =>
        line.startsWith("http://localhost:3000/")
      );
    expect(link).toBeDefined();
    const url = new URL(link!);
    expect(url.pathname).toBe("/verify-email");
    expect(url.search).toBe("");
    const token = new URLSearchParams(
      url.hash.slice(1)
    ).get("token");
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(storeEmailVerificationToken)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          email,
          tokenHash: hashEmailVerificationToken(token!),
        })
      );
  });
  it("normalizes the recipient email", async () => {
    await requestEmailVerification({
      email: " TEST@EXAMPLE.COM ",
    });
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: email })
    );
  });
  it("does not send during the resend cooldown", async () => {
    vi.mocked(storeEmailVerificationToken)
      .mockResolvedValue(false);
    await requestEmailVerification({ email });
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("rejects invalid email input before database access", async () => {
    await expect(
      requestEmailVerification({ email: "invalid" })
    ).rejects.toMatchObject({
      code: "INVALID_EMAIL_VERIFICATION_REQUEST",
    });
    expect(prisma.user.findUnique)
      .not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("rejects requests when SMTP is disabled", async () => {
    vi.mocked(isEmailEnabled).mockReturnValue(false);
    await expect(
      requestEmailVerification({ email })
    ).rejects.toMatchObject({
      code: "EMAIL_VERIFICATION_UNAVAILABLE",
    });
    expect(storeEmailVerificationToken)
      .not.toHaveBeenCalled();
  });
  it("does not expose SMTP delivery failures", async () => {
    vi.mocked(sendEmail).mockRejectedValue(
      new Error("Sensitive SMTP error")
    );
    const warning = vi
      .spyOn(console, "warn")
      .mockImplementation(() => {});
    try {
      await expect(
        requestEmailVerification({ email })
      ).resolves.toBeUndefined();
      expect(warning).toHaveBeenCalledWith(
        "Email verification delivery failed"
      );
      expect(storeEmailVerificationToken)
        .toHaveBeenCalledTimes(1);
    } finally {
      warning.mockRestore();
    }
  });
  it("returns normally for an existing account", async () => {
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce({
        id: "existing-user",
      } as Awaited<
        ReturnType<typeof prisma.user.findUnique>
      >);
    await expect(
      requestEmailVerification({ email })
    ).resolves.toBeUndefined();
    expect(storeEmailVerificationToken)
      .not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("does not send if token storage fails", async () => {
    vi.mocked(storeEmailVerificationToken)
      .mockRejectedValue(new Error("Database failure"));
    await expect(
      requestEmailVerification({ email })
    ).rejects.toThrow("Database failure");
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
describe("Complete email verification service", () => {
  it("hashes the password and completes verification", async () => {
    await verifyEmail(input);
    expect(hashPassword)
      .toHaveBeenCalledWith(input.password);
    expect(completeEmailVerification)
      .toHaveBeenCalledWith({
        tokenHash: hashEmailVerificationToken(input.token),
        name: input.name,
        passwordHash: "mock-password-hash",
      });
  });
  it("rejects invalid or expired tokens", async () => {
    vi.mocked(findValidEmailVerificationToken)
      .mockResolvedValue(null);
    await expect(
      verifyEmail(input)
    ).rejects.toMatchObject({
      code: "INVALID_EMAIL_VERIFICATION_TOKEN",
    });
    expect(hashPassword).not.toHaveBeenCalled();
    expect(completeEmailVerification)
      .not.toHaveBeenCalled();
  });
  it("rejects failed atomic verification", async () => {
    vi.mocked(completeEmailVerification)
      .mockResolvedValue(false);
    await expect(
      verifyEmail(input)
    ).rejects.toMatchObject({
      code: "EMAIL_VERIFICATION_FAILED",
    });
  });
  it("does not consume the token if hashing fails", async () => {
    vi.mocked(hashPassword)
      .mockRejectedValue(new Error("Hashing failed"));
    await expect(
      verifyEmail(input)
    ).rejects.toThrow("Hashing failed");
    expect(completeEmailVerification)
      .not.toHaveBeenCalled();
  });
  it("rejects administrator injection", async () => {
    await expect(
      verifyEmail({
        ...input,
        isPlatformAdmin: true,
      })
    ).rejects.toMatchObject({
      code: "INVALID_EMAIL_VERIFICATION_INPUT",
    });
    expect(hashPassword).not.toHaveBeenCalled();
  });
});
