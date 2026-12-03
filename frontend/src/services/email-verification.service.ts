import { z } from "zod";
import { apiRequest } from "@/lib/api-client";
const requestVerificationResponseSchema = z.object({
  success: z.literal(true),
  message: z.string(),
  data: z.object({
    accepted: z.literal(true),
  }),
});
const completeVerificationResponseSchema = z.object({
  success: z.literal(true),
  message: z.string(),
  data: z.object({
    verified: z.literal(true),
    registered: z.literal(true),
  }),
});
interface CompleteVerificationCredentials {
  token: string;
  name: string;
  password: string;
}
export async function requestEmailVerification(
  email: string
): Promise<void> {
  await apiRequest(
    "/auth/request-verification",
    requestVerificationResponseSchema,
    {
      method: "POST",
      body: { email },
    }
  );
}
export async function resendEmailVerification(
  email: string
): Promise<void> {
  await apiRequest(
    "/auth/resend-verification",
    requestVerificationResponseSchema,
    {
      method: "POST",
      body: { email },
    }
  );
}
export async function completeEmailVerification(
  credentials: CompleteVerificationCredentials
): Promise<void> {
  await apiRequest(
    "/auth/verify-email",
    completeVerificationResponseSchema,
    {
      method: "POST",
      body: {
        token: credentials.token,
        name: credentials.name,
        password: credentials.password,
      },
    }
  );
}
