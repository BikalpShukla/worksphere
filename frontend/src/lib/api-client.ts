import { z } from "zod";

import { env } from "@/lib/env";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);

    this.name = "ApiError";
  }
}

interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  accessToken?: string;
  signal?: AbortSignal;
  idempotencyKey?: string;
}

const apiErrorSchema = z.object({
  success: z.literal(false),

  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

function buildApiUrl(path: string): string {
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("#")
  ) {
    throw new ApiError(
      "Invalid API request path",
      0,
      "INVALID_API_PATH"
    );
  }

  const base = new URL(`${env.API_BASE_URL}/`);
  const url = new URL(path.slice(1), base);

  if (
    url.origin !== base.origin ||
    !url.pathname.startsWith(base.pathname)
  ) {
    throw new ApiError(
      "Invalid API request destination",
      0,
      "INVALID_API_PATH"
    );
  }

  return url.toString();
}

export async function apiRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  options: ApiRequestOptions = {}
): Promise<T> {
  const url = buildApiUrl(path);

  const headers = new Headers({
    Accept: "application/json",
  });

  const isFormData =
    typeof FormData !== "undefined" &&
    options.body instanceof FormData;
  if (options.idempotencyKey) {
    headers.set("Idempotency-Key", options.idempotencyKey);
  }
  if (options.body !== undefined && !isFormData) {
    headers.set(
      "Content-Type",
      "application/json"
    );
  }

  if (options.accessToken) {
    headers.set(
      "Authorization",
      `Bearer ${options.accessToken}`
    );
  }

  let response: Response;

  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      credentials: "include",
      cache: "no-store",
      redirect: "error",

      ...(options.body !== undefined
        ? { body: isFormData ? options.body as FormData : JSON.stringify(options.body) }
        : {}),

      ...(options.signal
        ? { signal: options.signal }
        : {}),
    });
  } catch (error) {
    if (options.signal?.aborted) {
      throw error;
    }

    throw new ApiError(
      "Unable to connect to the server",
      0,
      "NETWORK_ERROR"
    );
  }

  let payload: unknown;

  try {
    payload = response.status === 204 ? undefined : await response.json();
  } catch {
    throw new ApiError(
      "Invalid server response",
      response.status,
      "INVALID_API_RESPONSE"
    );
  }

  if (!response.ok) {
    const result =
      apiErrorSchema.safeParse(payload);

    if (result.success) {
      throw new ApiError(
        result.data.error.message,
        response.status,
        result.data.error.code
      );
    }

    throw new ApiError(
      "Request failed",
      response.status,
      "API_REQUEST_FAILED"
    );
  }

  const result = schema.safeParse(payload);

  if (!result.success) {
    throw new ApiError(
      "Invalid server response",
      response.status,
      "INVALID_API_RESPONSE"
    );
  }

  return result.data;
}
