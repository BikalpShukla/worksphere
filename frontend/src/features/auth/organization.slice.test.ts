import {
  describe,
  expect,
  it,
} from "vitest";

import reducer, {
  selectOrganization,
  clearOrganization,
} from "./organization.slice";

import {
  setSession,
  clearSession,
  setAuthUnavailable,
} from "./auth.slice";

import {
  createAuthSession,
  TEST_EXPIRES_AT,
} from "@/test/auth-fixtures";

import { makeStore } from "@/store";

const ORGANIZATION_A =
  "44444444-4444-4444-8444-444444444444";

const ORGANIZATION_B =
  "55555555-5555-4555-8555-555555555555";

describe("Organization Redux Slice", () => {
  function authenticatedStore() {
    const store = makeStore();

    store.dispatch(
      setSession({
        session: createAuthSession(),
        expiresAt: TEST_EXPIRES_AT,
      })
    );

    return store;
  }

  it("should initialize organization state", () => {
    const state = reducer(undefined, {
      type: "unknown",
    });

    expect(state).toEqual({
      selectedOrganizationId: null,
      sessionId: null,
    });
  });

  it("should select an organization", () => {
    const state = reducer(
      undefined,
      selectOrganization(ORGANIZATION_A)
    );

    expect(state.selectedOrganizationId).toBe(
      ORGANIZATION_A
    );
  });

  it("should switch between organizations", () => {
    const previousState = reducer(
      undefined,
      selectOrganization(ORGANIZATION_A)
    );

    const state = reducer(
      previousState,
      selectOrganization(ORGANIZATION_B)
    );

    expect(state.selectedOrganizationId).toBe(
      ORGANIZATION_B
    );
  });

  it("should clear selected organization", () => {
    const previousState = reducer(
      undefined,
      selectOrganization(ORGANIZATION_A)
    );

    const state = reducer(
      previousState,
      clearOrganization()
    );

    expect(state.selectedOrganizationId).toBeNull();
  });

  it("should associate organization state with the session", () => {
    const session = createAuthSession();

    const state = reducer(
      undefined,
      setSession({
        session,
        expiresAt: TEST_EXPIRES_AT,
      })
    );

    expect(state.sessionId).toBe(session.sessionId);
    expect(state.selectedOrganizationId).toBeNull();
  });

  it("should preserve organization during token refresh", () => {
    const store = authenticatedStore();

    store.dispatch(
      selectOrganization(ORGANIZATION_A)
    );

    store.dispatch(
      setSession({
        session: createAuthSession({
          accessToken: "replacement-token",
        }),
        expiresAt: TEST_EXPIRES_AT + 900000,
      })
    );

    expect(
      store.getState().organization
        .selectedOrganizationId
    ).toBe(ORGANIZATION_A);
  });

  it("should clear organization when session changes", () => {
    const store = authenticatedStore();

    store.dispatch(
      selectOrganization(ORGANIZATION_A)
    );

    store.dispatch(
      setSession({
        session: createAuthSession({
          sessionId: "new-session-id",
        }),
        expiresAt: TEST_EXPIRES_AT,
      })
    );

    expect(
      store.getState().organization
    ).toEqual({
      selectedOrganizationId: null,
      sessionId: "new-session-id",
    });
  });

  it("should clear organization state after logout", () => {
    const store = authenticatedStore();

    store.dispatch(
      selectOrganization(ORGANIZATION_A)
    );

    store.dispatch(clearSession());

    expect(
      store.getState().organization
    ).toEqual({
      selectedOrganizationId: null,
      sessionId: null,
    });

    expect(
      store.getState().auth.status
    ).toBe("unauthenticated");
  });

  it("should clear organization when authentication is unavailable", () => {
    const store = authenticatedStore();

    store.dispatch(
      selectOrganization(ORGANIZATION_A)
    );

    store.dispatch(
      setAuthUnavailable("Network error")
    );

    expect(
      store.getState().organization
    ).toEqual({
      selectedOrganizationId: null,
      sessionId: null,
    });
  });

  it("should preserve session identity when clearing organization", () => {
    const store = authenticatedStore();

    const sessionId =
      store.getState().auth.sessionId;

    store.dispatch(
      selectOrganization(ORGANIZATION_A)
    );

    store.dispatch(clearOrganization());

    expect(
      store.getState().organization.sessionId
    ).toBe(sessionId);

    expect(
      store.getState().organization
        .selectedOrganizationId
    ).toBeNull();
  });

  it("should keep authentication unchanged during workspace switching", () => {
    const store = authenticatedStore();

    const authBefore = store.getState().auth;

    store.dispatch(
      selectOrganization(ORGANIZATION_A)
    );

    store.dispatch(
      selectOrganization(ORGANIZATION_B)
    );

    expect(store.getState().auth).toBe(authBefore);
  });

  it("should isolate separate Redux store instances", () => {
    const firstStore = authenticatedStore();
    const secondStore = makeStore();

    firstStore.dispatch(
      selectOrganization(ORGANIZATION_A)
    );

    expect(
      secondStore.getState().organization
        .selectedOrganizationId
    ).toBeNull();

    expect(
      secondStore.getState().auth.status
    ).toBe("initializing");
  });

  it("should ignore unrelated actions", () => {
    const previousState = reducer(
      undefined,
      selectOrganization(ORGANIZATION_A)
    );

    const state = reducer(previousState, {
      type: "unrelated/action",
    });

    expect(state).toBe(previousState);
  });
});