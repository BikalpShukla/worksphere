import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
  fireEvent,
} from "@testing-library/react";

import AuthGuard from "./AuthGuard";

import {
  selectOrganization,
} from "./organization.slice";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  dispatch: vi.fn(),
  retrySession: vi.fn(),
  refetch: vi.fn(),
  useAuth: vi.fn(),
  useMemberships: vi.fn(),
  useAppSelector: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mocks.replace,
  }),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("@/hooks/useMemberships", () => ({
  useMemberships: mocks.useMemberships,
}));

vi.mock("@/store/hooks", () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: mocks.useAppSelector,
}));

const membership = {
  membershipId: "membership-1",
  organizationId: "organization-1",
  organizationName: "Alpha Technologies",
  role: "TEAM_MEMBER",
};

function renderGuard() {
  return render(
    <AuthGuard requiredRole="TEAM_MEMBER">
      <div>Protected dashboard</div>
    </AuthGuard>
  );
}

describe("AuthGuard", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.useAuth.mockReturnValue({
      user: {
        id: "user-1",
        isPlatformAdmin: false,
      },
      status: "authenticated",
      retrySession: mocks.retrySession,
    });

    mocks.useAppSelector.mockReturnValue(
      "organization-1"
    );

    mocks.useMemberships.mockReturnValue({
      memberships: [membership],
      selectedMembership: membership,
      isPending: false,
      isFetching: false,
      isError: false,
      refetch: mocks.refetch,
    });
  });

  it("should show authentication loading state", () => {
    mocks.useAuth.mockReturnValue({
      status: "initializing",
    });

    renderGuard();

    expect(screen.getByRole("status"))
      .toHaveTextContent("Verifying authentication");

    expect(screen.queryByText("Protected dashboard"))
      .not.toBeInTheDocument();
  });

  it("should redirect unauthenticated users", () => {
    mocks.useAuth.mockReturnValue({
      status: "unauthenticated",
    });

    renderGuard();

    expect(mocks.replace)
      .toHaveBeenCalledWith("/login");

    expect(screen.queryByText("Protected dashboard"))
      .not.toBeInTheDocument();
  });

  it("should display unavailable session state", () => {
    mocks.useAuth.mockReturnValue({
      status: "unavailable",
      retrySession: mocks.retrySession,
    });

    renderGuard();

    expect(screen.getByRole("alert"))
      .toHaveTextContent("Unable to verify your session");

    fireEvent.click(
      screen.getByRole("button", { name: "Retry" })
    );

    expect(mocks.retrySession)
      .toHaveBeenCalledTimes(1);
  });

  it("should allow platform administrators", () => {
    mocks.useAuth.mockReturnValue({
      status: "authenticated",
      user: { isPlatformAdmin: true },
    });

    render(
      <AuthGuard platformOnly>
        <div>Platform dashboard</div>
      </AuthGuard>
    );

    expect(screen.getByText("Platform dashboard"))
      .toBeInTheDocument();
  });

  it("should deny platform access to normal users", () => {
    render(
      <AuthGuard platformOnly>
        <div>Platform dashboard</div>
      </AuthGuard>
    );

    expect(screen.getByText("Access denied"))
      .toBeInTheDocument();

    expect(screen.queryByText("Platform dashboard"))
      .not.toBeInTheDocument();
  });

  it.each(["isPending", "isFetching"])(
    "should show organization loading for %s",
    (property) => {
      mocks.useMemberships.mockReturnValue({
        memberships: [],
        selectedMembership: null,
        [property]: true,
      });

      renderGuard();

      expect(screen.getByRole("status"))
        .toHaveTextContent(
          "Verifying organization access"
        );
    }
  );

  it("should allow retry after membership failure", () => {
    mocks.useMemberships.mockReturnValue({
      memberships: [],
      selectedMembership: null,
      isError: true,
      refetch: mocks.refetch,
    });

    renderGuard();

    expect(screen.getByRole("alert"))
      .toHaveTextContent(
        "Unable to verify organization permissions"
      );

    fireEvent.click(
      screen.getByRole("button", { name: "Retry" })
    );

    expect(mocks.refetch)
      .toHaveBeenCalledTimes(1);
  });

  it("should require an active organization", () => {
    mocks.useMemberships.mockReturnValue({
      memberships: [],
      selectedMembership: null,
    });

    renderGuard();

    expect(screen.getByRole("alert"))
      .toHaveTextContent(
        "Select an active organization"
      );

    expect(
      screen.getByRole("link", {
        name: "Select organization",
      })
    ).toHaveAttribute("href", "/login");
  });

  it("should allow the correct organization role", () => {
    renderGuard();

    expect(screen.getByText("Protected dashboard"))
      .toBeInTheDocument();
  });

  it.each([
    "ORGANIZATION_OWNER",
    "PROJECT_MANAGER",
    "AUDITOR",
  ])(
    "should deny incorrect dashboard role %s",
    (role) => {
      mocks.useMemberships.mockReturnValue({
        memberships: [],
        selectedMembership: {
          ...membership,
          role,
        },
      });

      renderGuard();

      expect(screen.getByText("Access denied"))
        .toBeInTheDocument();

      expect(screen.queryByText("Protected dashboard"))
        .not.toBeInTheDocument();
    }
  );

  it("should automatically select a single organization", () => {
    mocks.useAppSelector.mockReturnValue(null);

    mocks.useMemberships.mockReturnValue({
      memberships: [membership],
      selectedMembership: null,
    });

    renderGuard();

    expect(mocks.dispatch)
      .toHaveBeenCalledWith(
        selectOrganization("organization-1")
      );
  });

  it("should not automatically select multiple organizations", () => {
    mocks.useAppSelector.mockReturnValue(null);

    mocks.useMemberships.mockReturnValue({
      memberships: [
        membership,
        {
          ...membership,
          organizationId: "organization-2",
        },
      ],
      selectedMembership: null,
    });

    renderGuard();

    expect(mocks.dispatch)
      .not.toHaveBeenCalled();
  });

  it("should preserve an existing organization selection", () => {
    renderGuard();

    expect(mocks.dispatch)
      .not.toHaveBeenCalled();
  });

  it("should not bypass organization roles for platform admins", () => {
    mocks.useAuth.mockReturnValue({
      status: "authenticated",
      user: { isPlatformAdmin: true },
    });

    mocks.useMemberships.mockReturnValue({
      memberships: [],
      selectedMembership: null,
    });

    renderGuard();

    expect(screen.queryByText("Protected dashboard"))
      .not.toBeInTheDocument();
  });
});