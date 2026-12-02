import {
  afterEach,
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

import OrganizationSelector from "./OrganizationSelector";

import {
  selectOrganization,
  clearOrganization,
} from "./organization.slice";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  dispatch: vi.fn(),
  refetch: vi.fn(),
  useAppSelector: vi.fn(),
  useMemberships: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mocks.replace,
  }),
}));

vi.mock("@/store/hooks", () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: mocks.useAppSelector,
}));

vi.mock("@/hooks/useMemberships", () => ({
  useMemberships: mocks.useMemberships,
}));

const alpha = {
  membershipId: "membership-1",
  organizationId: "organization-1",
  organizationName: "Alpha Technologies",
  role: "TEAM_MEMBER",
};

const beta = {
  membershipId: "membership-2",
  organizationId: "organization-2",
  organizationName: "Beta Technologies",
  role: "PROJECT_MANAGER",
};

describe("OrganizationSelector", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    window.history.replaceState(
      {},
      "",
      "/login"
    );

    mocks.useAppSelector.mockReturnValue({
      id: "user-1",
      isPlatformAdmin: false,
    });

    mocks.useMemberships.mockReturnValue({
      memberships: [alpha, beta],
      isPending: false,
      isFetching: false,
      isError: false,
      refetch: mocks.refetch,
    });
  });

  afterEach(() => {
    window.history.replaceState({}, "", "/");
  });

  it("should render workspace selection", () => {
    render(<OrganizationSelector />);

    expect(
      screen.getByRole("region", {
        name: "Organization selection",
      })
    ).toBeInTheDocument();

    expect(screen.getByText("Select your workspace"))
      .toBeInTheDocument();
  });

  it("should display all available organizations", () => {
    render(<OrganizationSelector />);

    expect(screen.getByText("Alpha Technologies"))
      .toBeInTheDocument();

    expect(screen.getByText("Beta Technologies"))
      .toBeInTheDocument();

    expect(screen.getByText("Team Member"))
      .toBeInTheDocument();

    expect(screen.getByText("Project Manager"))
      .toBeInTheDocument();
  });

  it("should not redirect automatically with multiple memberships", () => {
    render(<OrganizationSelector />);

    expect(mocks.replace)
      .not.toHaveBeenCalled();
  });

  it("should select a team member workspace", () => {
    render(<OrganizationSelector />);

    fireEvent.click(
      screen.getByRole("button", {
        name: /Alpha Technologies/,
      })
    );

    expect(mocks.dispatch)
      .toHaveBeenCalledWith(
        selectOrganization("organization-1")
      );

    expect(mocks.replace)
      .toHaveBeenCalledWith("/member/dashboard");
  });

  it("should select a project manager workspace", () => {
    render(<OrganizationSelector />);

    fireEvent.click(
      screen.getByRole("button", {
        name: /Beta Technologies/,
      })
    );

    expect(mocks.dispatch)
      .toHaveBeenCalledWith(
        selectOrganization("organization-2")
      );

    expect(mocks.replace)
      .toHaveBeenCalledWith("/manager/dashboard");
  });

  it("should automatically select a single membership", () => {
    mocks.useMemberships.mockReturnValue({
      memberships: [alpha],
    });

    render(<OrganizationSelector />);

    expect(mocks.dispatch)
      .toHaveBeenCalledWith(
        selectOrganization("organization-1")
      );

    expect(mocks.replace)
      .toHaveBeenCalledWith("/member/dashboard");
  });

  it("should prevent automatic redirect during manual workspace switching", () => {
    window.history.replaceState(
      {},
      "",
      "/login?selectWorkspace=true"
    );

    mocks.useMemberships.mockReturnValue({
      memberships: [alpha],
    });

    render(<OrganizationSelector />);

    expect(screen.getByText("Alpha Technologies"))
      .toBeInTheDocument();

    expect(mocks.dispatch)
      .not.toHaveBeenCalled();

    expect(mocks.replace)
      .not.toHaveBeenCalled();
  });

  it("should allow explicit selection after workspace switching", () => {
    window.history.replaceState(
      {},
      "",
      "/login?selectWorkspace=true"
    );

    mocks.useMemberships.mockReturnValue({
      memberships: [alpha],
    });

    render(<OrganizationSelector />);

    fireEvent.click(
      screen.getByRole("button", {
        name: /Alpha Technologies/,
      })
    );

    expect(mocks.dispatch)
      .toHaveBeenCalledWith(
        selectOrganization("organization-1")
      );

    expect(mocks.replace)
      .toHaveBeenCalledWith("/member/dashboard");
  });

  it("should display platform administration for administrators", () => {
    mocks.useAppSelector.mockReturnValue({
      isPlatformAdmin: true,
    });

    render(<OrganizationSelector />);

    expect(
      screen.getByRole("button", {
        name: "Platform Administration",
      })
    ).toBeInTheDocument();
  });

  it("should hide platform administration for normal users", () => {
    render(<OrganizationSelector />);

    expect(
      screen.queryByRole("button", {
        name: "Platform Administration",
      })
    ).not.toBeInTheDocument();
  });

  it("should allow platform workspace selection", () => {
    mocks.useAppSelector.mockReturnValue({
      isPlatformAdmin: true,
    });

    render(<OrganizationSelector />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Platform Administration",
      })
    );

    expect(mocks.dispatch)
      .toHaveBeenCalledWith(clearOrganization());

    expect(mocks.replace)
      .toHaveBeenCalledWith("/platform/dashboard");
  });

  it("should not automatically redirect platform administrators", () => {
    mocks.useAppSelector.mockReturnValue({
      isPlatformAdmin: true,
    });

    mocks.useMemberships.mockReturnValue({
      memberships: [alpha],
    });

    render(<OrganizationSelector />);

    expect(mocks.replace)
      .not.toHaveBeenCalled();
  });

  it.each(["isPending", "isFetching"])(
    "should show loading state for %s",
    (property) => {
      mocks.useMemberships.mockReturnValue({
        memberships: [alpha],
        [property]: true,
      });

      render(<OrganizationSelector />);

      expect(screen.getByRole("status"))
        .toHaveTextContent("Loading organizations");

      expect(mocks.replace)
        .not.toHaveBeenCalled();
    }
  );

  it("should display membership error and retry", () => {
    mocks.useMemberships.mockReturnValue({
      memberships: [],
      isError: true,
      refetch: mocks.refetch,
    });

    render(<OrganizationSelector />);

    expect(screen.getByRole("alert"))
      .toHaveTextContent(
        "Unable to retrieve organizations"
      );

    fireEvent.click(
      screen.getByRole("button", { name: "Retry" })
    );

    expect(mocks.refetch)
      .toHaveBeenCalledTimes(1);
  });

  it("should display empty membership state", () => {
    mocks.useMemberships.mockReturnValue({
      memberships: [],
    });

    render(<OrganizationSelector />);

    expect(
      screen.getByText(
        /You do not have any active organization memberships/
      )
    ).toBeInTheDocument();
  });

  it("should not automatically redirect without a user", () => {
    mocks.useAppSelector.mockReturnValue(null);

    mocks.useMemberships.mockReturnValue({
      memberships: [alpha],
    });

    render(<OrganizationSelector />);

    expect(mocks.replace)
      .not.toHaveBeenCalled();
  });
});