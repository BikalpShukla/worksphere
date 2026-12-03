import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AuthGuard from "./AuthGuard";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  memberships: vi.fn(),
  dispatch: vi.fn(),
  replace: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mocks.replace,
  }),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: mocks.auth,
}));
vi.mock("@/hooks/useMemberships", () => ({
  useMemberships: mocks.memberships,
}));
vi.mock("@/store/hooks", () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: () =>
    "11111111-1111-4111-8111-111111111111",
}));
const membership = {
  organizationId: "11111111-1111-4111-8111-111111111111",
  role: "TEAM_MEMBER",
};
function setMembershipState(
  overrides: Record<string, unknown> = {}
) {
  mocks.memberships.mockReturnValue({
    memberships: [membership],
    selectedMembership: membership,
    isPending: false,
    isFetching: false,
    isError: false,
    refetch: mocks.refetch,
    ...overrides,
  });
}
function dashboard() {
  return (
    <AuthGuard requiredRole="TEAM_MEMBER">
      <div>Protected dashboard</div>
    </AuthGuard>
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockReturnValue({
    status: "authenticated",
    user: { isPlatformAdmin: false },
    retrySession: vi.fn(),
  });
  setMembershipState();
});
describe("AuthGuard membership refetch regression", () => {
  it("renders a verified dashboard", () => {
    render(dashboard());
    expect(
      screen.getByText("Protected dashboard")
    ).toBeInTheDocument();
  });
  it("preserves dashboard during background refetch", () => {
    const view = render(dashboard());
    const original = screen.getByText(
      "Protected dashboard"
    );
    setMembershipState({ isFetching: true });
    view.rerender(dashboard());
    expect(
      screen.getByText("Protected dashboard")
    ).toBe(original);
    expect(
      screen.queryByText("Verifying organization access...")
    ).not.toBeInTheDocument();
  });
  it("blocks access during initial membership loading", () => {
    setMembershipState({
      memberships: [],
      selectedMembership: null,
      isPending: true,
      isFetching: true,
    });
    render(dashboard());
    expect(
      screen.getByText("Verifying organization access...")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Protected dashboard")
    ).not.toBeInTheDocument();
  });
  it("blocks access while fetching without a selected membership", () => {
    setMembershipState({
      selectedMembership: null,
      isFetching: true,
    });
    render(dashboard());
    expect(
      screen.getByText("Verifying organization access...")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Protected dashboard")
    ).not.toBeInTheDocument();
  });
  it("denies incorrect roles during background refetch", () => {
    setMembershipState({
      selectedMembership: {
        ...membership,
        role: "AUDITOR",
      },
      isFetching: true,
    });
    render(dashboard());
    expect(
      screen.getByText("Access denied")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Protected dashboard")
    ).not.toBeInTheDocument();
  });
  it("removes dashboard when membership is revoked", () => {
    const view = render(dashboard());
    setMembershipState({
      memberships: [],
      selectedMembership: null,
    });
    view.rerender(dashboard());
    expect(
      screen.queryByText("Protected dashboard")
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Select an active organization to continue."
      )
    ).toBeInTheDocument();
  });
  it("blocks dashboard when membership verification fails", () => {
    const view = render(dashboard());
    setMembershipState({
      isError: true,
    });
    view.rerender(dashboard());
    expect(
      screen.getByText(
        "Unable to verify organization permissions."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Protected dashboard")
    ).not.toBeInTheDocument();
  });
  it("blocks dashboard when authentication is lost", () => {
    const view = render(dashboard());
    mocks.auth.mockReturnValue({
      status: "unauthenticated",
      user: null,
      retrySession: vi.fn(),
    });
    view.rerender(dashboard());
    expect(mocks.replace).toHaveBeenCalledWith("/login");
    expect(
      screen.queryByText("Protected dashboard")
    ).not.toBeInTheDocument();
  });
});
