import type { ReactNode } from "react";

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  renderHook,
  waitFor,
} from "@testing-library/react";

import { Provider } from "react-redux";

import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";

import { makeStore } from "@/store";

import {
  setSession,
  clearSession,
} from "@/features/auth/auth.slice";

import {
  selectOrganization,
} from "@/features/auth/organization.slice";

import {
  createAuthSession,
} from "@/test/auth-fixtures";

import {
  getMemberships,
} from "@/services/membership.service";

import type {
  UserMembership,
} from "@/types/auth.types";

import { useMemberships } from "./useMemberships";

vi.mock("@/services/membership.service", () => ({
  getMemberships: vi.fn(),
}));

const session = createAuthSession();

const alpha: UserMembership = {
  membershipId: "membership-1",
  organizationId: "organization-1",
  organizationName: "Alpha Technologies",
  organizationSlug: "alpha-technologies",
  role: "TEAM_MEMBER",
};

const beta: UserMembership = {
  membershipId: "membership-2",
  organizationId: "organization-2",
  organizationName: "Beta Technologies",
  organizationSlug: "beta-technologies",
  role: "PROJECT_MANAGER",
};

function setup(authenticated = true) {
  const store = makeStore();

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
      },
    },
  });

  if (authenticated) {
    store.dispatch(
      setSession({
        session,
        expiresAt: Date.now() + 900000,
      })
    );
  }

  function Wrapper({
    children,
  }: {
    children: ReactNode;
  }) {
    return (
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      </Provider>
    );
  }

  return {
    store,
    queryClient,
    wrapper: Wrapper,
  };
}

describe("useMemberships", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(getMemberships)
      .mockResolvedValue([alpha, beta]);
  });

  it("should fetch memberships for authenticated users", async () => {
    const { store, wrapper } = setup();

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.memberships)
      .toEqual([alpha, beta]);

    expect(getMemberships)
      .toHaveBeenCalledWith(store);
  });

  it("should not fetch during session initialization", () => {
    const { wrapper } = setup(false);

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    expect(result.current.memberships).toEqual([]);

    expect(result.current.selectedMembership)
      .toBeNull();

    expect(result.current.fetchStatus)
      .toBe("idle");

    expect(getMemberships)
      .not.toHaveBeenCalled();
  });

  it("should not fetch for unauthenticated users", () => {
    const { store, wrapper } = setup(false);

    store.dispatch(clearSession());

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    expect(result.current.fetchStatus)
      .toBe("idle");

    expect(getMemberships)
      .not.toHaveBeenCalled();
  });

  it("should fetch after authentication becomes available", async () => {
    const { store, wrapper } = setup(false);

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    expect(getMemberships)
      .not.toHaveBeenCalled();

    act(() => {
      store.dispatch(
        setSession({
          session,
          expiresAt: Date.now() + 900000,
        })
      );
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.memberships)
      .toEqual([alpha, beta]);
  });

  it("should return null when no organization is selected", async () => {
    const { wrapper } = setup();

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.selectedMembership)
      .toBeNull();
  });

  it("should resolve the selected organization membership", async () => {
    const { store, wrapper } = setup();

    store.dispatch(
      selectOrganization(alpha.organizationId)
    );

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.selectedMembership)
        .toEqual(alpha);
    });
  });

  it("should update membership after workspace switching", async () => {
    const { store, wrapper } = setup();

    store.dispatch(
      selectOrganization(alpha.organizationId)
    );

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.selectedMembership)
        .toEqual(alpha);
    });

    act(() => {
      store.dispatch(
        selectOrganization(beta.organizationId)
      );
    });

    expect(result.current.selectedMembership)
      .toEqual(beta);
  });

  it("should reject unknown organization selection", async () => {
    const { store, wrapper } = setup();

    store.dispatch(
      selectOrganization("unknown-organization")
    );

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.selectedMembership)
      .toBeNull();
  });

  it("should handle empty membership lists", async () => {
    vi.mocked(getMemberships)
      .mockResolvedValueOnce([]);

    const { wrapper } = setup();

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.memberships).toEqual([]);

    expect(result.current.selectedMembership)
      .toBeNull();
  });

  it("should expose membership request failures", async () => {
    const error = new Error("Membership request failed");

    vi.mocked(getMemberships)
      .mockRejectedValueOnce(error);

    const { wrapper } = setup();

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.error).toBe(error);

    expect(result.current.memberships).toEqual([]);

    expect(getMemberships)
      .toHaveBeenCalledTimes(1);
  });

  it("should recover after explicit refetch", async () => {
    vi.mocked(getMemberships)
      .mockRejectedValueOnce(
        new Error("Temporary failure")
      );

    const { wrapper } = setup();

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    await act(async () => {
      await result.current.refetch();
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.memberships)
      .toEqual([alpha, beta]);

    expect(getMemberships)
      .toHaveBeenCalledTimes(2);
  });

  it("should scope cached memberships by user and session", async () => {
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(
      queryClient.getQueryData([
        "auth",
        "memberships",
        session.user.id,
        session.sessionId,
      ])
    ).toEqual([alpha, beta]);
  });

  it("should refetch when session identity changes", async () => {
    const { store, wrapper } = setup();

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    vi.mocked(getMemberships)
      .mockResolvedValueOnce([beta]);

    act(() => {
      store.dispatch(
        setSession({
          session: createAuthSession({
            sessionId: "different-session",
          }),
          expiresAt: Date.now() + 900000,
        })
      );
    });

    await waitFor(() => {
      expect(result.current.memberships)
        .toEqual([beta]);
    });

    expect(getMemberships)
      .toHaveBeenCalledTimes(2);
  });

  it("should remove visible memberships after logout", async () => {
    const { store, wrapper } = setup();

    const { result } = renderHook(
      () => useMemberships(),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    act(() => {
      store.dispatch(clearSession());
    });

    await waitFor(() => {
      expect(result.current.memberships).toEqual([]);
    });

    expect(result.current.selectedMembership)
      .toBeNull();
  });
});