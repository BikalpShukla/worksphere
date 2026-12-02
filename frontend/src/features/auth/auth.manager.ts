import type { AppStore } from "@/store";

import type {
  AuthSession,
  LoginCredentials,
} from "@/types/auth.types";

import * as authService from "@/services/auth.service";

import { ApiError } from "@/lib/api-client";

import {
  setSession,
  clearSession,
  setAuthUnavailable,
} from "./auth.slice";

interface SessionIdentity {
  userId: string;
  sessionId: string;
}

interface AuthOperations {
  queue: Promise<void>;
  refreshPromise: Promise<AuthSession> | null;
  restorePromise: Promise<void> | null;
}

const operations = new WeakMap<AppStore, AuthOperations>();

function getOperations(store: AppStore): AuthOperations {
  let state = operations.get(store);

  if (!state) {
    state = {
      queue: Promise.resolve(),
      refreshPromise: null,
      restorePromise: null,
    };

    operations.set(store, state);
  }

  return state;
}

function getIdentity(
  store: AppStore
): SessionIdentity | null {
  const auth = store.getState().auth;

  if (
    auth.status !== "authenticated" ||
    !auth.user ||
    !auth.sessionId
  ) {
    return null;
  }

  return {
    userId: auth.user.id,
    sessionId: auth.sessionId,
  };
}

function sameIdentity(
  first: SessionIdentity | null,
  second: SessionIdentity | null
): boolean {
  return (
    first?.userId === second?.userId &&
    first?.sessionId === second?.sessionId
  );
}

function sessionChangedError(): ApiError {
  return new ApiError(
    "Authentication session changed",
    401,
    "AUTHENTICATION_SESSION_CHANGED"
  );
}

function assertIdentity(
  store: AppStore,
  expected: SessionIdentity | null
): void {
  if (!sameIdentity(getIdentity(store), expected)) {
    throw sessionChangedError();
  }
}

async function withBrowserAuthLock<T>(
  callback: () => Promise<T>
): Promise<T> {
  if (
    typeof navigator !== "undefined" &&
    navigator.locks
  ) {
    return navigator.locks.request(
      "worksphere-auth-session",
      callback
    );
  }

  return callback();
}

function enqueue<T>(
  store: AppStore,
  callback: () => Promise<T>
): Promise<T> {
  const state = getOperations(store);

  const result = state.queue.then(
    () => withBrowserAuthLock(callback)
  );

  state.queue = result.then(
    () => undefined,
    () => undefined
  );

  return result;
}

function applySession(
  store: AppStore,
  session: AuthSession
): void {
  store.dispatch(
    setSession({
      session,
      expiresAt: Date.now() + session.expiresIn * 1000,
    })
  );
}

export function signIn(
  store: AppStore,
  credentials: LoginCredentials
): Promise<AuthSession> {
  return enqueue(store, async () => {
    const session = await authService.login(credentials);

    applySession(store, session);

    return session;
  });
}

async function performRefresh(
  store: AppStore,
  expected = getIdentity(store)
): Promise<AuthSession> {
  assertIdentity(store, expected);

  let session: AuthSession;

  try {
    session = await authService.refresh();
  } catch (error) {
    assertIdentity(store, expected);

    if (
      error instanceof ApiError &&
      error.statusCode === 401
    ) {
      store.dispatch(clearSession());
    } else {
      store.dispatch(
        setAuthUnavailable(
          "Unable to restore your session. Please try again."
        )
      );
    }

    throw error;
  }

  assertIdentity(store, expected);

  if (
    expected &&
    (
      session.sessionId !== expected.sessionId ||
      session.user.id !== expected.userId
    )
  ) {
    store.dispatch(clearSession());

    throw sessionChangedError();
  }

  applySession(store, session);

  return session;
}

export function refreshSession(
  store: AppStore
): Promise<AuthSession> {
  const state = getOperations(store);

  if (state.refreshPromise) {
    return state.refreshPromise;
  }

  const expected = getIdentity(store);

  state.refreshPromise = enqueue(
    store,
    () => performRefresh(store, expected)
  ).finally(() => {
    state.refreshPromise = null;
  });

  return state.refreshPromise;
}

export function restoreSession(
  store: AppStore
): Promise<void> {
  const state = getOperations(store);

  if (state.restorePromise) {
    return state.restorePromise;
  }

  if (
    store.getState().auth.status === "authenticated"
  ) {
    return Promise.resolve();
  }

  state.restorePromise = refreshSession(store)
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      state.restorePromise = null;
    });

  return state.restorePromise;
}

export async function getValidAccessToken(
  store: AppStore
): Promise<string> {
  const auth = store.getState().auth;
  const expected = getIdentity(store);

  if (!expected || !auth.accessToken) {
    throw new ApiError(
      "Authentication required",
      401,
      "AUTHENTICATION_REQUIRED"
    );
  }

  const REFRESH_BUFFER_MS = 30_000;

  if (
    auth.expiresAt &&
    auth.expiresAt > Date.now() + REFRESH_BUFFER_MS
  ) {
    return auth.accessToken;
  }

  const session = await refreshSession(store);

  assertIdentity(store, expected);

  if (
    session.sessionId !== expected.sessionId ||
    session.user.id !== expected.userId ||
    !session.accessToken
  ) {
    throw sessionChangedError();
  }

  return session.accessToken;
}

export function signOut(
  store: AppStore,
  allSessions = false
): Promise<void> {
  const requestedIdentity = getIdentity(store);

  return enqueue(store, async () => {
    if (requestedIdentity) {
      assertIdentity(store, requestedIdentity);
    }

    let auth = store.getState().auth;

    if (!auth.accessToken) {
      if (auth.status === "unauthenticated") {
        return;
      }

      await performRefresh(store);

      auth = store.getState().auth;
    }

    const expected = getIdentity(store);
    let accessToken = auth.accessToken;

    if (!expected || !accessToken) {
      throw new ApiError(
        "Authentication required",
        401,
        "AUTHENTICATION_REQUIRED"
      );
    }

    const logoutRequest = allSessions
      ? authService.logoutAll
      : authService.logout;

    try {
      await logoutRequest(accessToken);
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        error.statusCode !== 401
      ) {
        throw error;
      }

      assertIdentity(store, expected);

      const session = await performRefresh(
        store,
        expected
      );

      assertIdentity(store, expected);

      accessToken = session.accessToken;

      await logoutRequest(accessToken);
    }

    assertIdentity(store, expected);

    store.dispatch(clearSession());
  });
}