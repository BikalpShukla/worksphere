import { z } from "zod";

import type { AppStore } from "@/store";

import {
  apiRequest,
  ApiError,
} from "@/lib/api-client";

import {
  getValidAccessToken,
  refreshSession,
} from "@/features/auth/auth.manager";

interface AuthenticatedRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  idempotencyKey?: string;
}

export async function authenticatedRequest<T>(
  store: AppStore,
  path: string,
  schema: z.ZodType<T>,
  options: AuthenticatedRequestOptions = {}
): Promise<T> {
  if (
    path.startsWith("/auth/") &&
    path !== "/auth/memberships"
  ) {
    throw new ApiError(
      "Use the authentication service for auth requests",
      0,
      "INVALID_AUTH_REQUEST"
    );
  }

  const originalAuth = store.getState().auth;

  if (
    originalAuth.status !== "authenticated" ||
    !originalAuth.user ||
    !originalAuth.sessionId
  ) {
    throw new ApiError(
      "Authentication required",
      401,
      "AUTHENTICATION_REQUIRED"
    );
  }

  const originalSessionId = originalAuth.sessionId;
  const originalUserId = originalAuth.user.id;

  function isOriginalSession(): boolean {
    const auth = store.getState().auth;

    return (
      auth.status === "authenticated" &&
      auth.sessionId === originalSessionId &&
      auth.user?.id === originalUserId
    );
  }

  function assertOriginalSession(): void {
    if (!isOriginalSession()) {
      throw new ApiError(
        "Authentication session changed",
        401,
        "AUTHENTICATION_SESSION_CHANGED"
      );
    }
  }

  const accessToken = await getValidAccessToken(store);

  assertOriginalSession();

  try {
    const result = await apiRequest(path, schema, {
      ...options,
      accessToken,
    });

    assertOriginalSession();

    return result;
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.statusCode !== 401 ||
      options.signal?.aborted
    ) {
      throw error;
    }

    const refreshableErrors = [
      "ACCESS_TOKEN_EXPIRED",
      "INVALID_ACCESS_TOKEN",
    ];

    if (!refreshableErrors.includes(error.code)) {
      throw error;
    }

    if (!isOriginalSession()) {
      throw error;
    }

    const currentAuth = store.getState().auth;

    const session =
      currentAuth.accessToken &&
      currentAuth.accessToken !== accessToken
        ? currentAuth
        : await refreshSession(store);

    assertOriginalSession();

    if (
      !session.accessToken ||
      session.sessionId !== originalSessionId ||
      session.user?.id !== originalUserId
    ) {
      throw new ApiError(
        "Authentication session changed",
        401,
        "AUTHENTICATION_SESSION_CHANGED"
      );
    }

    // Do not automatically replay business mutations.
    if (
      options.method &&
      options.method !== "GET"
    ) {
      throw new ApiError(
        "Session refreshed. Please retry the operation.",
        401,
        "REQUEST_RETRY_REQUIRED"
      );
    }

    options.signal?.throwIfAborted();

    const result = await apiRequest(path, schema, {
      ...options,
      accessToken: session.accessToken,
    });

    assertOriginalSession();

    return result;
  }
}
