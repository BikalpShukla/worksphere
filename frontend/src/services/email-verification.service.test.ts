import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
vi.mock("@/lib/api-client", () => ({
  apiRequest: vi.fn(),
}));
import { apiRequest } from "@/lib/api-client";
import {
  requestEmailVerification,
  resendEmailVerification,
  completeEmailVerification,
} from "./email-verification.service";
const email = "user@example.com";
const credentials = {
  token: "a".repeat(64),
  name: "Example User",
  password: "Secure-Password-2026",
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiRequest).mockResolvedValue({
    success: true,
    message: "Accepted",
    data: { accepted: true },
  });
});
describe("Email verification API service", () => {
  it("requests email verification", async () => {
    await requestEmailVerification(email);
    expect(apiRequest).toHaveBeenCalledWith(
      "/auth/request-verification",
      expect.anything(),
      {
        method: "POST",
        body: { email },
      }
    );
  });
  it("requests verification resend", async () => {
    await resendEmailVerification(email);
    expect(apiRequest).toHaveBeenCalledWith(
      "/auth/resend-verification",
      expect.anything(),
      {
        method: "POST",
        body: { email },
      }
    );
  });
  it("completes account verification", async () => {
    await completeEmailVerification(credentials);
    expect(apiRequest).toHaveBeenCalledWith(
      "/auth/verify-email",
      expect.anything(),
      {
        method: "POST",
        body: credentials,
      }
    );
  });
  it("excludes unexpected account fields", async () => {
    const input = {
      ...credentials,
      confirmPassword: credentials.password,
      isPlatformAdmin: true,
      email,
    };
    await completeEmailVerification(input);
    expect(apiRequest).toHaveBeenCalledWith(
      "/auth/verify-email",
      expect.anything(),
      {
        method: "POST",
        body: credentials,
      }
    );
  });
  it("propagates request errors", async () => {
    const error = new Error("Request failed");
    vi.mocked(apiRequest).mockRejectedValueOnce(error);
    await expect(
      requestEmailVerification(email)
    ).rejects.toBe(error);
  });
  it("propagates resend errors", async () => {
    const error = new Error("Resend failed");
    vi.mocked(apiRequest).mockRejectedValueOnce(error);
    await expect(
      resendEmailVerification(email)
    ).rejects.toBe(error);
  });
  it("propagates verification errors", async () => {
    const error = new Error("Verification failed");
    vi.mocked(apiRequest).mockRejectedValueOnce(error);
    await expect(
      completeEmailVerification(credentials)
    ).rejects.toBe(error);
  });
});
