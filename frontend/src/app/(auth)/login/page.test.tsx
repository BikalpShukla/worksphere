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
  waitFor,
} from "@testing-library/react";

import {
  createAuthSession,
} from "@/test/auth-fixtures";

import type {
  LoginFormData,
} from "@/lib/validations/auth.schema";

import LoginPage from "./page";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  login: vi.fn(),
  retrySession: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock(
  "@/features/auth/OrganizationSelector",
  () => ({
    default: () => (
      <div data-testid="organization-selector">
        Organization selector
      </div>
    ),
  })
);

vi.mock(
  "@/features/auth/SessionControls",
  () => ({
    default: () => (
      <div data-testid="session-controls">
        Session controls
      </div>
    ),
  })
);

vi.mock("@/components/forms/LoginForm", () => ({
  default: ({
    onSubmit,
  }: {
    onSubmit: (
      data: LoginFormData
    ) => Promise<void>;
  }) => (
    <button
      type="button"
      onClick={() =>
        void onSubmit({
          email: "user@worksphere.example",
          password: "TestPassword@123",
        })
      }
    >
      Mock login form
    </button>
  ),
}));

const session = createAuthSession();

describe("LoginPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.login.mockResolvedValue(session);

    mocks.retrySession
      .mockResolvedValue(undefined);

    mocks.useAuth.mockReturnValue({
      user: null,
      status: "unauthenticated",
      login: mocks.login,
      retrySession: mocks.retrySession,
    });
  });

  it("should render WorkSphere branding", () => {
    render(<LoginPage />);

    expect(
      screen.getByText("WorkSphere", { exact: true })
    ).toBeInTheDocument();
  });

  it("should render the unauthenticated login page", () => {
    render(<LoginPage />);

    expect(
      screen.getByText("Sign in to continue to your workspace.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Welcome back!",
        level: 1,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Create an account",
      })
    ).toHaveAttribute("href", "/register");

    expect(
      screen.getByRole("button", {
        name: "Mock login form",
      })
    ).toBeInTheDocument();

    expect(
      screen.queryByTestId("organization-selector")
    ).not.toBeInTheDocument();
  });

  it("should forward login credentials", async () => {
    render(<LoginPage />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Mock login form",
      })
    );

    await waitFor(() => {
      expect(mocks.login)
        .toHaveBeenCalledWith({
          email: "user@worksphere.example",
          password: "TestPassword@123",
        });
    });
  });

  it("should display session initialization", () => {
    mocks.useAuth.mockReturnValue({
      status: "initializing",
      user: null,
    });

    render(<LoginPage />);

    expect(screen.getByRole("status"))
      .toHaveTextContent(
        "Restoring your session..."
      );

    expect(
      screen.queryByRole("button", {
        name: "Mock login form",
      })
    ).not.toBeInTheDocument();
  });

  it("should display unavailable session state", () => {
    mocks.useAuth.mockReturnValue({
      status: "unavailable",
      user: null,
      retrySession: mocks.retrySession,
    });

    render(<LoginPage />);

    expect(screen.getByRole("alert"))
      .toHaveTextContent(
        "Unable to restore your session."
      );

    expect(
      screen.getByRole("button", {
        name: "Retry",
      })
    ).toBeEnabled();
  });

  it("should retry session restoration", () => {
    mocks.useAuth.mockReturnValue({
      status: "unavailable",
      user: null,
      retrySession: mocks.retrySession,
    });

    render(<LoginPage />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Retry",
      })
    );

    expect(mocks.retrySession)
      .toHaveBeenCalledTimes(1);
  });

  it("should display authenticated user information", () => {
    mocks.useAuth.mockReturnValue({
      status: "authenticated",
      user: session.user,
    });

    render(<LoginPage />);

    expect(
      screen.getByText(session.user.name)
    ).toBeInTheDocument();

    expect(
      screen.getByText(session.user.email)
    ).toBeInTheDocument();

    expect(
      screen.getByText("Select your workspace")
    ).toBeInTheDocument();
  });

  it("should render authenticated workspace controls", () => {
    mocks.useAuth.mockReturnValue({
      status: "authenticated",
      user: session.user,
    });

    render(<LoginPage />);

    expect(
      screen.getByTestId("organization-selector")
    ).toBeInTheDocument();

    expect(
      screen.getByTestId("session-controls")
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Mock login form",
      })
    ).not.toBeInTheDocument();
  });

  it("should handle missing authenticated user defensively", () => {
    mocks.useAuth.mockReturnValue({
      status: "authenticated",
      user: null,
      login: mocks.login,
    });

    render(<LoginPage />);

    expect(
      screen.getByRole("button", {
        name: "Mock login form",
      })
    ).toBeInTheDocument();

    expect(
      screen.queryByTestId("organization-selector")
    ).not.toBeInTheDocument();
  });

  it("should update the page after successful authentication", () => {
    const { rerender } = render(<LoginPage />);

    expect(
      screen.getByRole("button", {
        name: "Mock login form",
      })
    ).toBeInTheDocument();

    mocks.useAuth.mockReturnValue({
      status: "authenticated",
      user: session.user,
    });

    rerender(<LoginPage />);

    expect(
      screen.getByTestId("organization-selector")
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Mock login form",
      })
    ).not.toBeInTheDocument();
  });
});
