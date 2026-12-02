import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { z } from "zod";

import { makeStore } from "@/store";

import {
  setSession,
  clearSession,
} from "@/features/auth/auth.slice";

import {
  createAuthSession,
} from "@/test/auth-fixtures";

import {
  apiRequest,
  ApiError,
} from "./api-client";

import {
  getValidAccessToken,
  refreshSession,
} from "@/features/auth/auth.manager";

import {
  authenticatedRequest,
} from "./authenticated-api-client";

vi.mock("@/lib/env", () => ({
  env: {
    API_BASE_URL: "http://localhost:5000/api/v1",
  },
}));

vi.mock("./api-client", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("./api-client")
    >();

  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

vi.mock("@/features/auth/auth.manager", () => ({
  getValidAccessToken: vi.fn(),
  refreshSession: vi.fn(),
}));

const session = createAuthSession();

const refreshedSession = createAuthSession({
  accessToken: "refreshed-access-token",
});

const schema = z.object({
  success: z.literal(true),
});

const payload = {
  success: true as const,
};

const expiredError = () =>
  new ApiError(
    "Access token expired",
    401,
    "ACCESS_TOKEN_EXPIRED"
  );

function authenticatedStore() {
  const store = makeStore();

  store.dispatch(
    setSession({
      session,
      expiresAt: Date.now() + 900000,
    })
  );

  return store;
}

describe("Authenticated API Client", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(getValidAccessToken)
      .mockResolvedValue(session.accessToken);

    vi.mocked(refreshSession)
      .mockResolvedValue(refreshedSession);

    vi.mocked(apiRequest)
      .mockResolvedValue(payload);
  });

  it("should attach valid access token", async () => {
    const store = authenticatedStore();

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).resolves.toEqual(payload);

    expect(getValidAccessToken)
      .toHaveBeenCalledWith(store);

    expect(apiRequest)
      .toHaveBeenCalledWith(
        "/projects",
        schema,
        {
          accessToken: session.accessToken,
        }
      );
  });

  it("should allow membership requests", async () => {
    await authenticatedRequest(
      authenticatedStore(),
      "/auth/memberships",
      schema
    );

    expect(apiRequest)
      .toHaveBeenCalledTimes(1);
  });

  it.each([
    "/auth/login",
    "/auth/refresh",
    "/auth/logout",
    "/auth/logout-all",
  ])(
    "should reject direct authentication request %s",
    async (path) => {
      await expect(
        authenticatedRequest(
          authenticatedStore(),
          path,
          schema
        )
      ).rejects.toMatchObject({
        code: "INVALID_AUTH_REQUEST",
      });

      expect(apiRequest)
        .not.toHaveBeenCalled();

      expect(getValidAccessToken)
        .not.toHaveBeenCalled();
    }
  );

  it("should forward request options", async () => {
    const controller = new AbortController();

    const options = {
      method: "PATCH" as const,
      body: { name: "Updated Project" },
      signal: controller.signal,
    };

    await authenticatedRequest(
      authenticatedStore(),
      "/projects",
      schema,
      options
    );

    expect(apiRequest)
      .toHaveBeenCalledWith(
        "/projects",
        schema,
        {
          ...options,
          accessToken: session.accessToken,
        }
      );
  });

  it("should propagate missing authentication", async () => {
    vi.mocked(getValidAccessToken)
      .mockRejectedValueOnce(
        new ApiError(
          "Authentication required",
          401,
          "AUTHENTICATION_REQUIRED"
        )
      );

    await expect(
      authenticatedRequest(
        makeStore(),
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_REQUIRED",
    });

    expect(apiRequest)
      .not.toHaveBeenCalled();
  });

  it.each([
    "ACCESS_TOKEN_EXPIRED",
    "INVALID_ACCESS_TOKEN",
  ])(
    "should refresh and retry GET after %s",
    async (code) => {
      const store = authenticatedStore();

      vi.mocked(apiRequest)
        .mockRejectedValueOnce(
          new ApiError(
            "Invalid access token",
            401,
            code
          )
        );

      await expect(
        authenticatedRequest(
          store,
          "/projects",
          schema
        )
      ).resolves.toEqual(payload);

      expect(refreshSession)
        .toHaveBeenCalledWith(store);

      expect(apiRequest)
        .toHaveBeenCalledTimes(2);

      expect(apiRequest)
        .toHaveBeenNthCalledWith(
          2,
          "/projects",
          schema,
          {
            accessToken:
              refreshedSession.accessToken,
          }
        );
    }
  );

  it("should retry explicit GET requests", async () => {
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError());

    await authenticatedRequest(
      authenticatedStore(),
      "/projects",
      schema,
      { method: "GET" }
    );

    expect(apiRequest)
      .toHaveBeenCalledTimes(2);
  });

  it.each([
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
  ] as const)(
    "should not automatically replay %s mutations",
    async (method) => {
      vi.mocked(apiRequest)
        .mockRejectedValueOnce(expiredError());

      await expect(
        authenticatedRequest(
          authenticatedStore(),
          "/projects",
          schema,
          { method }
        )
      ).rejects.toMatchObject({
        statusCode: 401,
        code: "REQUEST_RETRY_REQUIRED",
      });

      expect(refreshSession)
        .toHaveBeenCalledTimes(1);

      expect(apiRequest)
        .toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    [403, "TENANT_ACCESS_DENIED"],
    [404, "RESOURCE_NOT_FOUND"],
    [409, "TRANSACTION_CONFLICT"],
    [429, "RATE_LIMIT_EXCEEDED"],
    [500, "INTERNAL_SERVER_ERROR"],
    [401, "INVALID_AUTHENTICATION_SESSION"],
  ] as const)(
    "should not refresh for HTTP %s %s",
    async (status, code) => {
      const error = new ApiError(
        "Request failed",
        status,
        code
      );

      vi.mocked(apiRequest)
        .mockRejectedValueOnce(error);

      await expect(
        authenticatedRequest(
          authenticatedStore(),
          "/projects",
          schema
        )
      ).rejects.toBe(error);

      expect(refreshSession)
        .not.toHaveBeenCalled();
    }
  );

  it("should propagate unexpected errors", async () => {
    const error = new Error(
      "Unexpected request failure"
    );

    vi.mocked(apiRequest)
      .mockRejectedValueOnce(error);

    await expect(
      authenticatedRequest(
        authenticatedStore(),
        "/projects",
        schema
      )
    ).rejects.toBe(error);

    expect(refreshSession)
      .not.toHaveBeenCalled();
  });

  it("should not refresh aborted requests", async () => {
    const controller = new AbortController();

    controller.abort();

    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError());

    await expect(
      authenticatedRequest(
        authenticatedStore(),
        "/projects",
        schema,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      code: "ACCESS_TOKEN_EXPIRED",
    });

    expect(refreshSession)
      .not.toHaveBeenCalled();
  });

  it("should reuse a token refreshed by another request", async () => {
    const store = authenticatedStore();

    vi.mocked(apiRequest)
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: refreshedSession,
            expiresAt: Date.now() + 900000,
          })
        );

        throw expiredError();
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).resolves.toEqual(payload);

    expect(refreshSession)
      .not.toHaveBeenCalled();

    expect(apiRequest)
      .toHaveBeenNthCalledWith(
        2,
        "/projects",
        schema,
        {
          accessToken:
            refreshedSession.accessToken,
        }
      );
  });

  it("should not retry after logout", async () => {
    const store = authenticatedStore();

    vi.mocked(apiRequest)
      .mockImplementationOnce(async () => {
        store.dispatch(clearSession());

        throw expiredError();
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "ACCESS_TOKEN_EXPIRED",
    });

    expect(refreshSession)
      .not.toHaveBeenCalled();

    expect(apiRequest)
      .toHaveBeenCalledTimes(1);
  });

  it("should not retry after session identity changes", async () => {
    const store = authenticatedStore();

    vi.mocked(apiRequest)
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: createAuthSession({
              sessionId: "different-session",
            }),
            expiresAt: Date.now() + 900000,
          })
        );

        throw expiredError();
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "ACCESS_TOKEN_EXPIRED",
    });

    expect(refreshSession)
      .not.toHaveBeenCalled();
  });

  it("should reject changed session returned by refresh", async () => {
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError());

    vi.mocked(refreshSession)
      .mockResolvedValueOnce(
        createAuthSession({
          sessionId: "different-session",
        })
      );

    await expect(
      authenticatedRequest(
        authenticatedStore(),
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(apiRequest)
      .toHaveBeenCalledTimes(1);
  });

  it("should reject missing refreshed access token", async () => {
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError());

    vi.mocked(refreshSession)
      .mockResolvedValueOnce(
        createAuthSession({
          accessToken: "",
        })
      );

    await expect(
      authenticatedRequest(
        authenticatedStore(),
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });
  });

  it("should propagate refresh failure", async () => {
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError());

    const error = new ApiError(
      "Invalid refresh token",
      401,
      "INVALID_REFRESH_TOKEN"
    );

    vi.mocked(refreshSession)
      .mockRejectedValueOnce(error);

    await expect(
      authenticatedRequest(
        authenticatedStore(),
        "/projects",
        schema
      )
    ).rejects.toBe(error);

    expect(apiRequest)
      .toHaveBeenCalledTimes(1);
  });

  it("should retry at most once", async () => {
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError())
      .mockRejectedValueOnce(expiredError());

    await expect(
      authenticatedRequest(
        authenticatedStore(),
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "ACCESS_TOKEN_EXPIRED",
    });

    expect(refreshSession)
      .toHaveBeenCalledTimes(1);

    expect(apiRequest)
      .toHaveBeenCalledTimes(2);
  });
});
describe("Authenticated Request Identity Security", () => {
  const differentSession = createAuthSession({
    sessionId: "different-session",
    accessToken: "different-access-token",
    user: {
      ...session.user,
      id: "different-user",
    },
  });

  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(getValidAccessToken)
      .mockResolvedValue(session.accessToken);

    vi.mocked(refreshSession)
      .mockResolvedValue(refreshedSession);

    vi.mocked(apiRequest)
      .mockResolvedValue(payload);
  });

  it("should reject account switching before the first request", async () => {
    const store = authenticatedStore();

    vi.mocked(getValidAccessToken)
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: differentSession,
            expiresAt: Date.now() + 900000,
          })
        );

        return differentSession.accessToken;
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(apiRequest)
      .not.toHaveBeenCalled();
  });

  it("should reject logout during token retrieval", async () => {
    const store = authenticatedStore();

    vi.mocked(getValidAccessToken)
      .mockImplementationOnce(async () => {
        store.dispatch(clearSession());

        return session.accessToken;
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(apiRequest)
      .not.toHaveBeenCalled();
  });

  it("should reject a different user with the original session ID", async () => {
    const store = authenticatedStore();

    vi.mocked(getValidAccessToken)
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: {
              ...differentSession,
              sessionId: session.sessionId,
            },
            expiresAt: Date.now() + 900000,
          })
        );

        return differentSession.accessToken;
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(apiRequest)
      .not.toHaveBeenCalled();
  });

  it("should discard a successful response after account switching", async () => {
    const store = authenticatedStore();

    vi.mocked(apiRequest)
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: differentSession,
            expiresAt: Date.now() + 900000,
          })
        );

        return payload;
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });
  });

  it("should discard a successful response after logout", async () => {
    const store = authenticatedStore();

    vi.mocked(apiRequest)
      .mockImplementationOnce(async () => {
        store.dispatch(clearSession());

        return payload;
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });
  });

  it("should reject a different user returned by refresh", async () => {
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError());

    vi.mocked(refreshSession)
      .mockResolvedValueOnce({
        ...differentSession,
        sessionId: session.sessionId,
      });

    await expect(
      authenticatedRequest(
        authenticatedStore(),
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(apiRequest)
      .toHaveBeenCalledTimes(1);
  });

  it("should prevent retry when store identity changes during refresh", async () => {
    const store = authenticatedStore();

    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError());

    vi.mocked(refreshSession)
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: differentSession,
            expiresAt: Date.now() + 900000,
          })
        );

        return refreshedSession;
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(apiRequest)
      .toHaveBeenCalledTimes(1);
  });

  it("should discard retry response after account switching", async () => {
    const store = authenticatedStore();

    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError())
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: differentSession,
            expiresAt: Date.now() + 900000,
          })
        );

        return payload;
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema
      )
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(apiRequest)
      .toHaveBeenCalledTimes(2);
  });

  it("should not replay a request aborted during refresh", async () => {
    const store = authenticatedStore();
    const controller = new AbortController();

    vi.mocked(apiRequest)
      .mockRejectedValueOnce(expiredError());

    vi.mocked(refreshSession)
      .mockImplementationOnce(async () => {
        controller.abort();

        return refreshedSession;
      });

    await expect(
      authenticatedRequest(
        store,
        "/projects",
        schema,
        { signal: controller.signal }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });

    expect(apiRequest)
      .toHaveBeenCalledTimes(1);
  });
});