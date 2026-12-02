import { z } from "zod";

import { apiRequest } from "@/lib/api-client";

import type {
  AuthSession,
  LoginCredentials,
  LogoutResult,
} from "@/types/auth.types";

const authUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  isPlatformAdmin: z.boolean(),
  isActive: z.boolean(),
  emailVerifiedAt: z.iso.datetime().nullable(),
});

const authSessionSchema = z.object({
  user: authUserSchema,
  sessionId: z.uuid(),
  accessToken: z.string().min(1),
  tokenType: z.literal("Bearer"),
  expiresIn: z.number().int().positive(),
});

const authResponseSchema = z.object({
  success: z.literal(true),
  message: z.string(),
  data: authSessionSchema,
});

const logoutResponseSchema = z.object({
  success: z.literal(true),
  message: z.string(),

  data: z.object({
    revokedSessions: z.number().int().nonnegative(),
  }),
});

export async function login(
  credentials: LoginCredentials
): Promise<AuthSession> {
  const response = await apiRequest(
    "/auth/login",
    authResponseSchema,
    {
      method: "POST",

      body: {
        email: credentials.email,
        password: credentials.password,
      },
    }
  );

  return response.data;
}

export async function refresh(): Promise<AuthSession> {
  const response = await apiRequest(
    "/auth/refresh",
    authResponseSchema,
    {
      method: "POST",
    }
  );

  return response.data;
}

export async function logout(
  accessToken: string
): Promise<LogoutResult> {
  const response = await apiRequest(
    "/auth/logout",
    logoutResponseSchema,
    {
      method: "POST",
      accessToken,
    }
  );

  return response.data;
}

export async function logoutAll(
  accessToken: string
): Promise<LogoutResult> {
  const response = await apiRequest(
    "/auth/logout-all",
    logoutResponseSchema,
    {
      method: "POST",
      accessToken,
    }
  );

  return response.data;
}