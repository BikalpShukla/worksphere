import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  renderHook,
  act,
} from "@testing-library/react";

import { useAuth } from "./useAuth";

import { makeStore } from "@/store";

import {
  createAuthSession,
} from "@/test/auth-fixtures";

import {
  signIn,
  signOut,
  restoreSession,
} from "@/features/auth/auth.manager";

import type {
  AuthState,
  AuthStatus,
} from "@/types/auth.types";

const mocks = vi.hoisted(() => ({
  useAppStore: vi.fn(),
  useAppSelector: vi.fn(),
  cancelQueries: vi.fn(),
  clear: vi.fn(),
}));

vi.mock("@/store/hooks", () => ({
  useAppStore: mocks.useAppStore,
  useAppSelector: mocks.useAppSelector,
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    cancelQueries: mocks.cancelQueries,
    clear: mocks.clear,
  }),
}));

vi.mock("@/features/auth/auth.manager", () => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
  restoreSession: vi.fn(),
}));

const session = createAuthSession();

const credentials = {
  email: "user@worksphere.example",
  password: "TestPassword@123",
};

const store = makeStore();

function createState(
  overrides: Partial<AuthState> = {}
): AuthState {
  return {
    user: session.user,
    sessionId: session.sessionId,
    accessToken: session.accessToken,
    expiresAt: Date.now() + 900000,
    status: "authenticated",
    error: null,
    ...overrides,
  };
}

describe("useAuth", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.useAppStore.mockReturnValue(store);

    mocks.useAppSelector.mockImplementation(
      (selector) =>
        selector({
          ...store.getState(),
          auth: createState(),
        })
    );

    mocks.cancelQueries.mockResolvedValue(undefined);

    vi.mocked(signIn).mockResolvedValue(session);

    vi.mocked(signOut).mockResolvedValue(undefined);

    vi.mocked(restoreSession)
      .mockResolvedValue(undefined);
  });

  it("should expose authenticated user", () => {
    const { result } = renderHook(() => useAuth());

    expect(result.current.user).toEqual(session.user);

    expect(result.current.status)
      .toBe("authenticated");

    expect(result.current.error).toBeNull();

    expect(result.current.isAuthenticated)
      .toBe(true);

    expect(result.current.isInitializing)
      .toBe(false);
  });

  it.each([
    "initializing",
    "authenticated",
    "unauthenticated",
    "unavailable",
  ] as AuthStatus[])(
    "should derive authentication flags for %s",
    (status) => {
      mocks.useAppSelector.mockReturnValue(
        createState({ status })
      );

      const { result } = renderHook(() => useAuth());

      expect(result.current.status).toBe(status);

      expect(result.current.isAuthenticated)
        .toBe(status === "authenticated");

      expect(result.current.isInitializing)
        .toBe(status === "initializing");
    }
  );

  it("should expose session errors", () => {
    mocks.useAppSelector.mockReturnValue(
      createState({
        status: "unavailable",
        user: null,
        error: "Session unavailable",
      })
    );

    const { result } = renderHook(() => useAuth());

    expect(result.current.user).toBeNull();

    expect(result.current.error)
      .toBe("Session unavailable");
  });

  it("should clear cached data before login", async () => {
    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await expect(
        result.current.login(credentials)
      ).resolves.toEqual(session);
    });

    expect(mocks.cancelQueries)
      .toHaveBeenCalledTimes(1);

    expect(mocks.clear)
      .toHaveBeenCalledTimes(1);

    expect(signIn)
      .toHaveBeenCalledWith(store, credentials);

    expect(mocks.cancelQueries)
      .toHaveBeenCalledBefore(mocks.clear);

    expect(mocks.clear)
      .toHaveBeenCalledBefore(vi.mocked(signIn));
  });

  it("should propagate login errors", async () => {
    vi.mocked(signIn).mockRejectedValueOnce(
      new Error("Invalid credentials")
    );

    const { result } = renderHook(() => useAuth());

    await expect(
      result.current.login(credentials)
    ).rejects.toThrow("Invalid credentials");
  });

  it("should not login if query cancellation fails", async () => {
    mocks.cancelQueries.mockRejectedValueOnce(
      new Error("Cancellation failed")
    );

    const { result } = renderHook(() => useAuth());

    await expect(
      result.current.login(credentials)
    ).rejects.toThrow("Cancellation failed");

    expect(mocks.clear).not.toHaveBeenCalled();

    expect(signIn).not.toHaveBeenCalled();
  });

  it("should logout and clear cached data", async () => {
    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.logout();
    });

    expect(signOut)
      .toHaveBeenCalledWith(store);

    expect(mocks.cancelQueries)
      .toHaveBeenCalledTimes(1);

    expect(mocks.clear)
      .toHaveBeenCalledTimes(1);

    expect(vi.mocked(signOut))
      .toHaveBeenCalledBefore(mocks.cancelQueries);

    expect(mocks.cancelQueries)
      .toHaveBeenCalledBefore(mocks.clear);
  });

  it("should propagate logout errors", async () => {
    vi.mocked(signOut).mockRejectedValueOnce(
      new Error("Logout failed")
    );

    const { result } = renderHook(() => useAuth());

    await expect(
      result.current.logout()
    ).rejects.toThrow("Logout failed");

    expect(mocks.cancelQueries)
      .not.toHaveBeenCalled();

    expect(mocks.clear)
      .not.toHaveBeenCalled();
  });

  it("should logout all sessions", async () => {
    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.logoutAll();
    });

    expect(signOut)
      .toHaveBeenCalledWith(store, true);

    expect(mocks.cancelQueries)
      .toHaveBeenCalledTimes(1);

    expect(mocks.clear)
      .toHaveBeenCalledTimes(1);

    expect(vi.mocked(signOut))
      .toHaveBeenCalledBefore(mocks.cancelQueries);

    expect(mocks.cancelQueries)
      .toHaveBeenCalledBefore(mocks.clear);
  });

  it("should propagate logout-all errors", async () => {
    vi.mocked(signOut).mockRejectedValueOnce(
      new Error("Logout all failed")
    );

    const { result } = renderHook(() => useAuth());

    await expect(
      result.current.logoutAll()
    ).rejects.toThrow("Logout all failed");

    expect(mocks.cancelQueries)
      .not.toHaveBeenCalled();

    expect(mocks.clear)
      .not.toHaveBeenCalled();
  });

  it("should retry session restoration", async () => {
    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.retrySession();
    });

    expect(restoreSession)
      .toHaveBeenCalledWith(store);
  });

  it("should propagate unexpected restoration rejection", async () => {
    vi.mocked(restoreSession).mockRejectedValueOnce(
      new Error("Restoration failed")
    );

    const { result } = renderHook(() => useAuth());

    await expect(
      result.current.retrySession()
    ).rejects.toThrow("Restoration failed");
  });
});