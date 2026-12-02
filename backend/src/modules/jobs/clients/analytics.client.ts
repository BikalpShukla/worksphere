import "../../../config/env";

import { z } from "zod";
import { UnrecoverableError } from "bullmq";

const analyticsConfigSchema = z.object({
  ANALYTICS_SERVICE_URL: z
    .url()
    .default("http://127.0.0.1:8000"),

  ANALYTICS_SERVICE_API_KEY: z
    .string()
    .min(32)
    .max(256),

  ANALYTICS_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(120000)
    .default(30000),
});

const responseSchema = z.record(
  z.string(),
  z.unknown()
);

export const ANALYTICS_ENDPOINTS = [
  "project-health",
  "workload",
  "cycle-time",
  "delivery",
] as const;

export type AnalyticsEndpoint =
  (typeof ANALYTICS_ENDPOINTS)[number];

export function getAnalyticsConfig() {
  const parsed = analyticsConfigSchema.safeParse(
    process.env
  );

  if (!parsed.success) {
    throw new UnrecoverableError(
      "INVALID_ANALYTICS_CONFIGURATION"
    );
  }

  return parsed.data;
}

export async function requestAnalytics(
  endpoint: AnalyticsEndpoint,
  payload: object
) {
  const config = getAnalyticsConfig();

  const url = new URL(
    `/api/v1/analytics/${endpoint}`,
    config.ANALYTICS_SERVICE_URL
  );

  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "X-Service-Key":
          config.ANALYTICS_SERVICE_API_KEY,
      },

      body: JSON.stringify(payload),

      signal: AbortSignal.timeout(
        config.ANALYTICS_REQUEST_TIMEOUT_MS
      ),

      redirect: "error",
    });
  } catch {
    throw new Error(
      "ANALYTICS_SERVICE_UNAVAILABLE"
    );
  }

  if (!response.ok) {
    if (
      response.status >= 400 &&
      response.status < 500 &&
      ![408, 429].includes(response.status)
    ) {
      throw new UnrecoverableError(
        `ANALYTICS_REQUEST_REJECTED_${response.status}`
      );
    }

    throw new Error(
      `ANALYTICS_REQUEST_FAILED_${response.status}`
    );
  }

  const result = responseSchema.safeParse(
    await response.json()
  );

  if (!result.success) {
    throw new Error(
      "INVALID_ANALYTICS_RESPONSE"
    );
  }

  return result.data;
}