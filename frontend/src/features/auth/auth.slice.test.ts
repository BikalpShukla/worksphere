import {
  describe,
  expect,
  it,
} from "vitest";

import reducer, {
  setSession,
  clearSession,
  setAuthUnavailable,
  setAuthError,
  clearAuthError,
} from "./auth.slice";

import {
  createAuthSession,
  createAuthUser,
  TEST_EXPIRES_AT,
} from "@/test/auth-fixtures";

describe("Authentication Redux Slice", () => {
  function authenticatedState() {
    return reducer(
      undefined,
      setSession({
        session: createAuthSession(),
        expiresAt: TEST_EXPIRES_AT,
      })
    );
  }

  it("should initialize authentication state", () => {
    const state = reducer(undefined, {
      type: "unknown",
    });

    expect(state).toEqual({
      user: null,
      sessionId: null,
      accessToken: null,
      expiresAt: null,
      status: "initializing",
      error: null,
    });
  });

  it("should store a successful authentication session", () => {
    const session = createAuthSession();

    const state = reducer(
      undefined,
      setSession({
        session,
        expiresAt: TEST_EXPIRES_AT,
      })
    );

    expect(state).toEqual({
      user: session.user,
      sessionId: session.sessionId,
      accessToken: session.accessToken,
      expiresAt: TEST_EXPIRES_AT,
      status: "authenticated",
      error: null,
    });
  });

  it("should clear previous errors after successful login", () => {
    const previousState = reducer(
      undefined,
      setAuthError("Previous login failed")
    );

    const state = reducer(
      previousState,
      setSession({
        session: createAuthSession(),
        expiresAt: TEST_EXPIRES_AT,
      })
    );

    expect(state.error).toBeNull();
    expect(state.status).toBe("authenticated");
  });

  it("should update access token after refresh", () => {
    const session = createAuthSession({
      accessToken: "replacement-access-token",
    });

    const state = reducer(
      authenticatedState(),
      setSession({
        session,
        expiresAt: TEST_EXPIRES_AT + 900000,
      })
    );

    expect(state.accessToken).toBe(
      "replacement-access-token"
    );

    expect(state.expiresAt).toBe(
      TEST_EXPIRES_AT + 900000
    );

    expect(state.sessionId).toBe(session.sessionId);
  });

  it("should preserve platform administrator identity", () => {
    const session = createAuthSession({
      user: createAuthUser({
        isPlatformAdmin: true,
      }),
    });

    const state = reducer(
      undefined,
      setSession({
        session,
        expiresAt: TEST_EXPIRES_AT,
      })
    );

    expect(state.user?.isPlatformAdmin).toBe(true);
  });

  it("should replace the previous user session", () => {
    const session = createAuthSession({
      sessionId: "replacement-session",
      user: createAuthUser({
        id: "replacement-user",
        email: "another@worksphere.example",
      }),
    });

    const state = reducer(
      authenticatedState(),
      setSession({
        session,
        expiresAt: TEST_EXPIRES_AT,
      })
    );

    expect(state.user).toEqual(session.user);
    expect(state.sessionId).toBe(
      "replacement-session"
    );
  });

  it("should clear all credentials on logout", () => {
    const state = reducer(
      authenticatedState(),
      clearSession()
    );

    expect(state).toEqual({
      user: null,
      sessionId: null,
      accessToken: null,
      expiresAt: null,
      status: "unauthenticated",
      error: null,
    });
  });

  it("should safely clear an uninitialized session", () => {
    const state = reducer(
      undefined,
      clearSession()
    );

    expect(state.status).toBe("unauthenticated");
    expect(state.accessToken).toBeNull();
    expect(state.user).toBeNull();
  });

  it("should clear authentication data when unavailable", () => {
    const state = reducer(
      authenticatedState(),
      setAuthUnavailable("Network unavailable")
    );

    expect(state).toEqual({
      user: null,
      sessionId: null,
      accessToken: null,
      expiresAt: null,
      status: "unavailable",
      error: "Network unavailable",
    });
  });

  it("should store authentication errors", () => {
    const state = reducer(
      undefined,
      setAuthError("Invalid credentials")
    );

    expect(state.error).toBe("Invalid credentials");
    expect(state.status).toBe("initializing");
  });

  it("should preserve session when setting an error", () => {
    const previousState = authenticatedState();

    const state = reducer(
      previousState,
      setAuthError("Temporary request failure")
    );

    expect(state.user).toEqual(previousState.user);
    expect(state.accessToken).toBe(
      previousState.accessToken
    );

    expect(state.status).toBe("authenticated");
    expect(state.error).toBe(
      "Temporary request failure"
    );
  });

  it("should clear authentication errors", () => {
    const previousState = reducer(
      authenticatedState(),
      setAuthError("Temporary error")
    );

    const state = reducer(
      previousState,
      clearAuthError()
    );

    expect(state.error).toBeNull();
    expect(state.status).toBe("authenticated");
  });

  it("should recover from an unavailable state", () => {
    const previousState = reducer(
      undefined,
      setAuthUnavailable("Service unavailable")
    );

    const state = reducer(
      previousState,
      setSession({
        session: createAuthSession(),
        expiresAt: TEST_EXPIRES_AT,
      })
    );

    expect(state.status).toBe("authenticated");
    expect(state.error).toBeNull();
    expect(state.user).not.toBeNull();
  });

  it("should ignore unrelated actions", () => {
    const previousState = authenticatedState();

    const state = reducer(previousState, {
      type: "unrelated/action",
    });

    expect(state).toBe(previousState);
  });
});