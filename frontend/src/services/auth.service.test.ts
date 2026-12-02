import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  login,
  refresh,
  logout,
  logoutAll,
} from "./auth.service";

import {
  createAuthSession,
  createAuthUser,
} from "@/test/auth-fixtures";

vi.mock("@/lib/env", () => ({
  env: {
    API_BASE_URL:
      "http://localhost:5000/api/v1",
  },
}));

const fetchMock = vi.fn<typeof fetch>();

const credentials = {
  email: "user@worksphere.example",
  password: "TestPassword@123",
};

const ACCESS_TOKEN = "test-access-token";

function respond(
  payload: unknown,
  status = 200
): void {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(payload), {
      status,
      headers: {
        "Content-Type": "application/json",
      },
    })
  );
}

function authResponse(
  data: unknown = createAuthSession()
) {
  return {
    success: true,
    message: "Authentication successful",
    data,
  };
}

function logoutResponse(
  revokedSessions: unknown = 1
) {
  return {
    success: true,
    message: "Logout successful",
    data: {
      revokedSessions,
    },
  };
}

describe("Authentication Service", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("should authenticate valid credentials", async () => {
    const session = createAuthSession();

    respond(authResponse(session));

    await expect(
      login(credentials)
    ).resolves.toEqual(session);

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/v1/auth/login",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify(credentials),
      })
    );
  });

  it("should send only supported login fields", async () => {
    respond(authResponse());

    const input = {
      ...credentials,
      isPlatformAdmin: true,
    };

    await login(input);

    expect(
      fetchMock.mock.calls[0]?.[1]?.body
    ).toBe(JSON.stringify(credentials));
  });

  it("should support users without verified email", async () => {
    const session = createAuthSession({
      user: createAuthUser({
        emailVerifiedAt: null,
      }),
    });

    respond(authResponse(session));

    await expect(
      login(credentials)
    ).resolves.toEqual(session);
  });

  it("should preserve platform administrator identity", async () => {
    const session = createAuthSession({
      user: createAuthUser({
        isPlatformAdmin: true,
      }),
    });

    respond(authResponse(session));

    const result = await login(credentials);

    expect(result.user.isPlatformAdmin).toBe(true);
  });

  it("should reject invalid credentials", async () => {
    respond(
      {
        success: false,
        error: {
          code:
            "INVALID_AUTHENTICATION_CREDENTIALS",
          message: "Invalid credentials",
        },
      },
      401
    );

    await expect(
      login(credentials)
    ).rejects.toMatchObject({
      statusCode: 401,
      code:
        "INVALID_AUTHENTICATION_CREDENTIALS",
    });
  });

  it("should refresh authentication using cookies", async () => {
    const session = createAuthSession({
      accessToken: "replacement-access-token",
    });

    respond(authResponse(session));

    await expect(
      refresh()
    ).resolves.toEqual(session);

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/v1/auth/refresh",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      })
    );

    const options = fetchMock.mock.calls[0]?.[1];

    expect(options).not.toHaveProperty("body");

    expect(
      new Headers(options?.headers)
        .has("Authorization")
    ).toBe(false);
  });

  it("should reject an invalid refresh session", async () => {
    respond(
      {
        success: false,
        error: {
          code: "INVALID_REFRESH_TOKEN",
          message: "Invalid refresh token",
        },
      },
      401
    );

    await expect(
      refresh()
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "INVALID_REFRESH_TOKEN",
    });
  });

  it("should revoke the current session", async () => {
    respond(logoutResponse(1));

    await expect(
      logout(ACCESS_TOKEN)
    ).resolves.toEqual({
      revokedSessions: 1,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/v1/auth/logout",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      })
    );

    expect(
      new Headers(
        fetchMock.mock.calls[0]?.[1]?.headers
      ).get("Authorization")
    ).toBe(`Bearer ${ACCESS_TOKEN}`);
  });

  it("should revoke all user sessions", async () => {
    respond(logoutResponse(4));

    await expect(
      logoutAll(ACCESS_TOKEN)
    ).resolves.toEqual({
      revokedSessions: 4,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/v1/auth/logout-all",
      expect.objectContaining({
        method: "POST",
      })
    );

    expect(
      new Headers(
        fetchMock.mock.calls[0]?.[1]?.headers
      ).get("Authorization")
    ).toBe(`Bearer ${ACCESS_TOKEN}`);
  });

  it("should accept zero revoked sessions", async () => {
    respond(logoutResponse(0));

    await expect(
      logout(ACCESS_TOKEN)
    ).resolves.toEqual({
      revokedSessions: 0,
    });
  });

  it.each([
    {
      sessionId: "invalid-uuid",
    },
    {
      accessToken: "",
    },
    {
      tokenType: "Basic",
    },
    {
      expiresIn: 0,
    },
    {
      expiresIn: 1.5,
    },
    {
      user: {
        ...createAuthUser(),
        email: "invalid-email",
      },
    },
  ])(
    "should reject invalid authentication payload %#",
    async (overrides) => {
      respond(
        authResponse({
          ...createAuthSession(),
          ...overrides,
        })
      );

      await expect(
        login(credentials)
      ).rejects.toMatchObject({
        code: "INVALID_API_RESPONSE",
      });
    }
  );

  it.each([
    -1,
    1.5,
    "2",
  ])(
    "should reject invalid revoked session count %s",
    async (count) => {
      respond(logoutResponse(count));

      await expect(
        logout(ACCESS_TOKEN)
      ).rejects.toMatchObject({
        code: "INVALID_API_RESPONSE",
      });
    }
  );

  it("should propagate authentication network failures", async () => {
    fetchMock.mockRejectedValueOnce(
      new TypeError("Network unavailable")
    );

    await expect(
      login(credentials)
    ).rejects.toMatchObject({
      statusCode: 0,
      code: "NETWORK_ERROR",
    });
  });
});