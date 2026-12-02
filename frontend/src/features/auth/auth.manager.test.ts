import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { makeStore } from "@/store";

import {
  signIn,
  signOut,
  refreshSession,
  restoreSession,
  getValidAccessToken,
} from "./auth.manager";

import {
  setSession,
  clearSession,
} from "./auth.slice";

import {
  selectOrganization,
} from "./organization.slice";

import * as authService from "@/services/auth.service";

import { ApiError } from "@/lib/api-client";

import {
  createAuthSession,
} from "@/test/auth-fixtures";

vi.mock("@/lib/env", () => ({
  env: {
    API_BASE_URL: "http://localhost:5000/api/v1",
  },
}));

vi.mock("@/services/auth.service", () => ({
  login: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
}));

const credentials = {
  email: "user@worksphere.example",
  password: "TestPassword@123",
};

const NOW = 1796120100000;

const session = createAuthSession();

const refreshedSession = createAuthSession({
  accessToken: "refreshed-access-token",
});

function authenticatedStore(
  expiresAt = NOW + 900000
) {
  const store = makeStore();

  store.dispatch(
    setSession({
      session,
      expiresAt,
    })
  );

  return store;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe("Authentication Manager", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.spyOn(Date, "now").mockReturnValue(NOW);

    vi.mocked(authService.login)
      .mockResolvedValue(session);

    vi.mocked(authService.refresh)
      .mockResolvedValue(refreshedSession);

    vi.mocked(authService.logout)
      .mockResolvedValue({
        revokedSessions: 1,
      });

    vi.mocked(authService.logoutAll)
      .mockResolvedValue({
        revokedSessions: 3,
      });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("Sign In", () => {
    it("should authenticate and store session", async () => {
      const store = makeStore();

      await expect(
        signIn(store, credentials)
      ).resolves.toEqual(session);

      expect(authService.login)
        .toHaveBeenCalledWith(credentials);

      expect(store.getState().auth)
        .toMatchObject({
          user: session.user,
          sessionId: session.sessionId,
          accessToken: session.accessToken,
          expiresAt: NOW + 900000,
          status: "authenticated",
        });
    });

    it("should propagate login failures", async () => {
      const store = makeStore();

      const error = new ApiError(
        "Invalid credentials",
        401,
        "INVALID_AUTHENTICATION_CREDENTIALS"
      );

      vi.mocked(authService.login)
        .mockRejectedValueOnce(error);

      await expect(
        signIn(store, credentials)
      ).rejects.toBe(error);

      expect(store.getState().auth.accessToken)
        .toBeNull();
    });

    it("should recover after a failed queued login", async () => {
      const store = makeStore();

      vi.mocked(authService.login)
        .mockRejectedValueOnce(
          new Error("Login failed")
        );

      await expect(
        signIn(store, credentials)
      ).rejects.toThrow("Login failed");

      await expect(
        signIn(store, credentials)
      ).resolves.toEqual(session);

      expect(store.getState().auth.status)
        .toBe("authenticated");
    });
  });

  describe("Refresh Session", () => {
    it("should replace the access token", async () => {
      const store = authenticatedStore();

      await expect(
        refreshSession(store)
      ).resolves.toEqual(refreshedSession);

      expect(store.getState().auth.accessToken)
        .toBe(refreshedSession.accessToken);

      expect(store.getState().auth.expiresAt)
        .toBe(NOW + 900000);
    });

    it("should preserve selected organization", async () => {
      const store = authenticatedStore();

      store.dispatch(
        selectOrganization("organization-a")
      );

      await refreshSession(store);

      expect(
        store.getState().organization
          .selectedOrganizationId
      ).toBe("organization-a");
    });

    it("should deduplicate concurrent refresh requests", async () => {
      const store = authenticatedStore();

      const pending =
        deferred<typeof refreshedSession>();

      vi.mocked(authService.refresh)
        .mockReturnValueOnce(pending.promise);

      const first = refreshSession(store);
      const second = refreshSession(store);
      const third = refreshSession(store);

      expect(first).toBe(second);
      expect(second).toBe(third);

      pending.resolve(refreshedSession);

      const results = await Promise.all([
        first,
        second,
        third,
      ]);

      expect(results).toEqual([
        refreshedSession,
        refreshedSession,
        refreshedSession,
      ]);

      expect(authService.refresh)
        .toHaveBeenCalledTimes(1);
    });

    it("should allow a new refresh after completion", async () => {
      const store = authenticatedStore();

      await refreshSession(store);
      await refreshSession(store);

      expect(authService.refresh)
        .toHaveBeenCalledTimes(2);
    });

    it("should clear session after refresh rejection", async () => {
      const store = authenticatedStore();

      store.dispatch(
        selectOrganization("organization-a")
      );

      vi.mocked(authService.refresh)
        .mockRejectedValueOnce(
          new ApiError(
            "Invalid refresh token",
            401,
            "INVALID_REFRESH_TOKEN"
          )
        );

      await expect(
        refreshSession(store)
      ).rejects.toMatchObject({
        statusCode: 401,
      });

      expect(store.getState().auth.status)
        .toBe("unauthenticated");

      expect(store.getState().auth.accessToken)
        .toBeNull();

      expect(
        store.getState().organization
          .selectedOrganizationId
      ).toBeNull();
    });

    it("should mark authentication unavailable on network failure", async () => {
      const store = authenticatedStore();

      vi.mocked(authService.refresh)
        .mockRejectedValueOnce(
          new ApiError(
            "Network error",
            0,
            "NETWORK_ERROR"
          )
        );

      await expect(
        refreshSession(store)
      ).rejects.toMatchObject({
        code: "NETWORK_ERROR",
      });

      expect(store.getState().auth)
        .toMatchObject({
          status: "unavailable",
          accessToken: null,
          error:
            "Unable to restore your session. Please try again.",
        });
    });

    it("should recover after a failed refresh", async () => {
      const store = authenticatedStore();

      vi.mocked(authService.refresh)
        .mockRejectedValueOnce(
          new Error("Temporary failure")
        );

      await expect(
        refreshSession(store)
      ).rejects.toThrow("Temporary failure");

      await expect(
        refreshSession(store)
      ).resolves.toEqual(refreshedSession);

      expect(store.getState().auth.status)
        .toBe("authenticated");
    });

    it("should isolate refresh operations across stores", async () => {
      const first = authenticatedStore();
      const second = authenticatedStore();

      await Promise.all([
        refreshSession(first),
        refreshSession(second),
      ]);

      expect(authService.refresh)
        .toHaveBeenCalledTimes(2);
    });
  });

  describe("Session Restoration", () => {
    it("should restore an initializing session", async () => {
      const store = makeStore();

      await restoreSession(store);

      expect(authService.refresh)
        .toHaveBeenCalledTimes(1);

      expect(store.getState().auth.status)
        .toBe("authenticated");
    });

    it("should skip restoration when authenticated", async () => {
      const store = authenticatedStore();

      await restoreSession(store);

      expect(authService.refresh)
        .not.toHaveBeenCalled();
    });

    it("should deduplicate concurrent restoration", async () => {
      const store = makeStore();

      const first = restoreSession(store);
      const second = restoreSession(store);

      expect(first).toBe(second);

      await Promise.all([first, second]);

      expect(authService.refresh)
        .toHaveBeenCalledTimes(1);
    });

    it("should handle missing refresh session", async () => {
      const store = makeStore();

      vi.mocked(authService.refresh)
        .mockRejectedValueOnce(
          new ApiError(
            "Invalid refresh token",
            401,
            "INVALID_REFRESH_TOKEN"
          )
        );

      await expect(
        restoreSession(store)
      ).resolves.toBeUndefined();

      expect(store.getState().auth.status)
        .toBe("unauthenticated");
    });

    it("should handle restoration network failure", async () => {
      const store = makeStore();

      vi.mocked(authService.refresh)
        .mockRejectedValueOnce(
          new Error("Network unavailable")
        );

      await expect(
        restoreSession(store)
      ).resolves.toBeUndefined();

      expect(store.getState().auth.status)
        .toBe("unavailable");
    });
  });

  describe("Access Token Management", () => {
    it("should return an unexpired access token", async () => {
      const store = authenticatedStore();

      await expect(
        getValidAccessToken(store)
      ).resolves.toBe(session.accessToken);

      expect(authService.refresh)
        .not.toHaveBeenCalled();
    });

    it("should reject unauthenticated access", async () => {
      const store = makeStore();

      await expect(
        getValidAccessToken(store)
      ).rejects.toMatchObject({
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
      });
    });

    it.each([
      NOW - 1000,
      NOW,
      NOW + 10000,
      NOW + 30000,
    ])(
      "should refresh expired or expiring token %s",
      async (expiresAt) => {
        const store =
          authenticatedStore(expiresAt);

        await expect(
          getValidAccessToken(store)
        ).resolves.toBe(
          refreshedSession.accessToken
        );

        expect(authService.refresh)
          .toHaveBeenCalledTimes(1);
      }
    );

    it("should preserve token outside refresh buffer", async () => {
      const store =
        authenticatedStore(NOW + 30001);

      await expect(
        getValidAccessToken(store)
      ).resolves.toBe(session.accessToken);

      expect(authService.refresh)
        .not.toHaveBeenCalled();
    });
  });

  describe("Sign Out", () => {
    it("should revoke current session and clear state", async () => {
      const store = authenticatedStore();

      await signOut(store);

      expect(authService.logout)
        .toHaveBeenCalledWith(
          session.accessToken
        );

      expect(store.getState().auth.status)
        .toBe("unauthenticated");

      expect(store.getState().auth.accessToken)
        .toBeNull();
    });

    it("should revoke all sessions", async () => {
      const store = authenticatedStore();

      await signOut(store, true);

      expect(authService.logoutAll)
        .toHaveBeenCalledWith(
          session.accessToken
        );

      expect(authService.logout)
        .not.toHaveBeenCalled();

      expect(store.getState().auth.status)
        .toBe("unauthenticated");
    });

    it("should skip logout when already unauthenticated", async () => {
      const store = makeStore();

      store.dispatch(clearSession());

      await signOut(store);

      expect(authService.logout)
        .not.toHaveBeenCalled();

      expect(authService.refresh)
        .not.toHaveBeenCalled();
    });

    it("should restore session before logout when necessary", async () => {
      const store = makeStore();

      await signOut(store);

      expect(authService.refresh)
        .toHaveBeenCalledTimes(1);

      expect(authService.logout)
        .toHaveBeenCalledWith(
          refreshedSession.accessToken
        );

      expect(store.getState().auth.status)
        .toBe("unauthenticated");
    });

    it("should refresh and retry logout after 401", async () => {
      const store = authenticatedStore();

      vi.mocked(authService.logout)
        .mockRejectedValueOnce(
          new ApiError(
            "Access token expired",
            401,
            "ACCESS_TOKEN_EXPIRED"
          )
        );

      await signOut(store);

      expect(authService.logout)
        .toHaveBeenCalledTimes(2);

      expect(authService.logout)
        .toHaveBeenNthCalledWith(
          2,
          refreshedSession.accessToken
        );

      expect(authService.refresh)
        .toHaveBeenCalledTimes(1);

      expect(store.getState().auth.status)
        .toBe("unauthenticated");
    });

    it("should propagate logout network failures", async () => {
      const store = authenticatedStore();

      vi.mocked(authService.logout)
        .mockRejectedValueOnce(
          new Error("Logout failed")
        );

      await expect(
        signOut(store)
      ).rejects.toThrow("Logout failed");

      expect(store.getState().auth.status)
        .toBe("authenticated");
    });

    it("should propagate failed refresh during logout", async () => {
      const store = authenticatedStore();

      vi.mocked(authService.logout)
        .mockRejectedValueOnce(
          new ApiError(
            "Expired token",
            401,
            "ACCESS_TOKEN_EXPIRED"
          )
        );

      vi.mocked(authService.refresh)
        .mockRejectedValueOnce(
          new ApiError(
            "Invalid refresh token",
            401,
            "INVALID_REFRESH_TOKEN"
          )
        );

      await expect(
        signOut(store)
      ).rejects.toMatchObject({
        code: "INVALID_REFRESH_TOKEN",
      });

      expect(store.getState().auth.status)
        .toBe("unauthenticated");
    });
  });

  describe("Authentication Concurrency", () => {
    it("should serialize login followed by logout", async () => {
      const store = makeStore();

      const pending = deferred<typeof session>();

      vi.mocked(authService.login)
        .mockReturnValueOnce(pending.promise);

      const loginPromise =
        signIn(store, credentials);

      const logoutPromise = signOut(store);

      expect(authService.logout)
        .not.toHaveBeenCalled();

      pending.resolve(session);

      await Promise.all([
        loginPromise,
        logoutPromise,
      ]);

      expect(authService.logout)
        .toHaveBeenCalledWith(
          session.accessToken
        );

      expect(store.getState().auth.status)
        .toBe("unauthenticated");
    });

    it("should serialize refresh followed by logout", async () => {
      const store = authenticatedStore();

      const pending =
        deferred<typeof refreshedSession>();

      vi.mocked(authService.refresh)
        .mockReturnValueOnce(pending.promise);

      const refreshPromise =
        refreshSession(store);

      const logoutPromise = signOut(store);

      pending.resolve(refreshedSession);

      await Promise.all([
        refreshPromise,
        logoutPromise,
      ]);

      expect(authService.logout)
        .toHaveBeenCalledWith(
          refreshedSession.accessToken
        );

      expect(store.getState().auth.status)
        .toBe("unauthenticated");
    });

    it("should use browser authentication lock when available", async () => {
      const request = vi.fn(
        (
          _name: string,
          callback: () => Promise<unknown>
        ) => callback()
      );

      vi.stubGlobal("navigator", {
        locks: { request },
      });

      await signIn(
        makeStore(),
        credentials
      );

      expect(request)
        .toHaveBeenCalledWith(
          "worksphere-auth-session",
          expect.any(Function)
        );
    });

    it("should work without browser Web Locks", async () => {
      vi.stubGlobal("navigator", {});

      const store = makeStore();

      await signIn(store, credentials);

      expect(store.getState().auth.status)
        .toBe("authenticated");
    });
  });
});
describe("Authentication Session Identity Security", () => {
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

    vi.spyOn(Date, "now").mockReturnValue(NOW);

    vi.mocked(authService.login)
      .mockResolvedValue(differentSession);

    vi.mocked(authService.refresh)
      .mockResolvedValue(refreshedSession);

    vi.mocked(authService.logout)
      .mockResolvedValue({
        revokedSessions: 1,
      });

    vi.mocked(authService.logoutAll)
      .mockResolvedValue({
        revokedSessions: 3,
      });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("should reject refresh belonging to another session", async () => {
    const store = authenticatedStore();

    vi.mocked(authService.refresh)
      .mockResolvedValueOnce(differentSession);

    await expect(
      refreshSession(store)
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(store.getState().auth.status)
      .toBe("unauthenticated");

    expect(store.getState().auth.accessToken)
      .toBeNull();
  });

  it("should reject a different user with the same session ID", async () => {
    const store = authenticatedStore();

    vi.mocked(authService.refresh)
      .mockResolvedValueOnce({
        ...differentSession,
        sessionId: session.sessionId,
      });

    await expect(
      refreshSession(store)
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(store.getState().auth.user)
      .toBeNull();
  });

  it("should reject account switching during access token retrieval", async () => {
    const store = authenticatedStore(NOW - 1000);

    vi.mocked(authService.refresh)
      .mockResolvedValueOnce(differentSession);

    await expect(
      getValidAccessToken(store)
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });
  });

  it("should preserve a newer session when an old refresh completes", async () => {
    const store = authenticatedStore();

    vi.mocked(authService.refresh)
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: differentSession,
            expiresAt: NOW + 900000,
          })
        );

        return refreshedSession;
      });

    await expect(
      refreshSession(store)
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(store.getState().auth.sessionId)
      .toBe(differentSession.sessionId);
  });

  it("should preserve a newer session when an old refresh fails", async () => {
    const store = authenticatedStore();

    vi.mocked(authService.refresh)
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: differentSession,
            expiresAt: NOW + 900000,
          })
        );

        throw new ApiError(
          "Invalid refresh token",
          401,
          "INVALID_REFRESH_TOKEN"
        );
      });

    await expect(
      refreshSession(store)
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(store.getState().auth.user?.id)
      .toBe(differentSession.user.id);
  });

  it("should reject a queued refresh after account switching", async () => {
    const store = authenticatedStore();

    const loginPromise = signIn(store, credentials);
    const refreshPromise = refreshSession(store);

    await expect(loginPromise)
      .resolves.toEqual(differentSession);

    await expect(refreshPromise)
      .rejects.toMatchObject({
        code: "AUTHENTICATION_SESSION_CHANGED",
      });

    expect(authService.refresh)
      .not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "should prevent logout retry using another account, allSessions=%s",
    async (allSessions) => {
      const store = authenticatedStore();

      const logoutMock = allSessions
        ? vi.mocked(authService.logoutAll)
        : vi.mocked(authService.logout);

      logoutMock.mockRejectedValueOnce(
        new ApiError(
          "Expired access token",
          401,
          "ACCESS_TOKEN_EXPIRED"
        )
      );

      vi.mocked(authService.refresh)
        .mockResolvedValueOnce(differentSession);

      await expect(
        signOut(store, allSessions)
      ).rejects.toMatchObject({
        code: "AUTHENTICATION_SESSION_CHANGED",
      });

      expect(logoutMock)
        .toHaveBeenCalledTimes(1);

      expect(logoutMock)
        .toHaveBeenCalledWith(session.accessToken);
    }
  );

  it("should reject queued logout after account switching", async () => {
    const store = authenticatedStore();

    const loginPromise = signIn(store, credentials);
    const logoutPromise = signOut(store);

    await loginPromise;

    await expect(logoutPromise)
      .rejects.toMatchObject({
        code: "AUTHENTICATION_SESSION_CHANGED",
      });

    expect(authService.logout)
      .not.toHaveBeenCalled();

    expect(store.getState().auth.sessionId)
      .toBe(differentSession.sessionId);
  });

  it("should not clear a newer session after old logout completes", async () => {
    const store = authenticatedStore();

    vi.mocked(authService.logout)
      .mockImplementationOnce(async () => {
        store.dispatch(
          setSession({
            session: differentSession,
            expiresAt: NOW + 900000,
          })
        );

        return { revokedSessions: 1 };
      });

    await expect(
      signOut(store)
    ).rejects.toMatchObject({
      code: "AUTHENTICATION_SESSION_CHANGED",
    });

    expect(store.getState().auth.sessionId)
      .toBe(differentSession.sessionId);
  });
});