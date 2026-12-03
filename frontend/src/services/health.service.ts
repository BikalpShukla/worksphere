import { z } from "zod";
import { apiRequest } from "@/lib/api-client";
import { env } from "@/lib/env";
export const healthSchema = z.object({
  success: z.literal(true),
  status: z.literal("healthy"),
  service: z.literal("worksphere-backend"),
  environment: z.string(),
  timestamp: z.iso.datetime(),
  uptime: z.number().int().nonnegative(),
});
export const readinessSchema = z.discriminatedUnion("status", [
  z.object({
    success: z.literal(true),
    status: z.literal("ready"),
    service: z.literal("worksphere-backend"),
    checks: z.object({
      database: z.literal("healthy"),
    }),
    timestamp: z.iso.datetime(),
  }),
  z.object({
    success: z.literal(false),
    status: z.literal("not_ready"),
    service: z.literal("worksphere-backend"),
    checks: z.object({
      database: z.literal("unavailable"),
    }),
    timestamp: z.iso.datetime(),
  }),
]);
export function getBackendHealth(signal?: AbortSignal) {
  return apiRequest("/health", healthSchema, { signal });
}
export async function getBackendReadiness(signal?: AbortSignal) {
  const response = await fetch(
    `${env.API_BASE_URL}/health/ready`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal,
    }
  );
  if (response.status !== 200 && response.status !== 503) {
    throw new Error("Readiness check failed");
  }
  const result = readinessSchema.parse(await response.json());
  if (
    (response.status === 200 && result.status !== "ready") ||
    (response.status === 503 && result.status !== "not_ready")
  ) {
    throw new Error("Invalid readiness response");
  }
  return result;
}
