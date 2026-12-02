import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";

import SessionControls from "./SessionControls";

import {
  clearOrganization,
} from "./organization.slice";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  dispatch: vi.fn(),
  logout: vi.fn(),
  cancelQueries: vi.fn(),
  clear: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mocks.replace,
  }),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("@/store/hooks", () => ({
  useAppDispatch: () => mocks.dispatch,
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    cancelQueries: mocks.cancelQueries,
    clear: mocks.clear,
  }),
}));

function deferred() {
  let resolve!: () => void;

  const promise = new Promise<void>((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

describe("SessionControls", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.logout.mockResolvedValue(undefined);

    mocks.cancelQueries.mockResolvedValue(undefined);

    mocks.useAuth.mockReturnValue({
      user: {
        name: "Alpha Technologies Team Member",
      },
      logout: mocks.logout,
    });
  });

  it("should display the authenticated user", () => {
    render(<SessionControls />);

    expect(
      screen.getByText("Alpha Technologies Team Member")
    ).toBeInTheDocument();
  });

  it("should render both session controls", () => {
    render(<SessionControls />);

    expect(
      screen.getByRole("button", {
        name: "Switch workspace",
      })
    ).toBeEnabled();

    expect(
      screen.getByRole("button", {
        name: "Sign Out",
      })
    ).toBeEnabled();
  });

  it("should sign out and redirect to login", async () => {
    render(<SessionControls />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Sign Out",
      })
    );

    await waitFor(() => {
      expect(mocks.replace)
        .toHaveBeenCalledWith("/login");
    });

    expect(mocks.logout)
      .toHaveBeenCalledTimes(1);
  });

  it("should display logout errors", async () => {
    mocks.logout.mockRejectedValueOnce(
      new Error("Network unavailable")
    );

    render(<SessionControls />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Sign Out",
      })
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Unable to sign out. Please try again."
      );

    expect(mocks.replace)
      .not.toHaveBeenCalled();
  });

  it("should disable controls during logout", async () => {
    const pending = deferred();

    mocks.logout.mockReturnValueOnce(
      pending.promise
    );

    render(<SessionControls />);

    const signOut = screen.getByRole("button", {
      name: "Sign Out",
    });

    const switchWorkspace = screen.getByRole("button", {
      name: "Switch workspace",
    });

    fireEvent.click(signOut);

    expect(signOut).toBeDisabled();

    expect(switchWorkspace).toBeDisabled();

    await act(async () => {
      pending.resolve();
    });

    expect(signOut).toBeEnabled();

    expect(switchWorkspace).toBeEnabled();
  });

  it("should clear workspace state and open manual selection", async () => {
    render(<SessionControls />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Switch workspace",
      })
    );

    await waitFor(() => {
      expect(mocks.replace)
        .toHaveBeenCalledWith(
          "/login?selectWorkspace=true"
        );
    });

    expect(mocks.cancelQueries)
      .toHaveBeenCalledTimes(1);

    expect(mocks.clear)
      .toHaveBeenCalledTimes(1);

    expect(mocks.dispatch)
      .toHaveBeenCalledWith(clearOrganization());

    expect(mocks.logout)
      .not.toHaveBeenCalled();
  });

  it("should cancel queries before clearing workspace", async () => {
    const pending = deferred();

    mocks.cancelQueries.mockReturnValueOnce(
      pending.promise
    );

    render(<SessionControls />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Switch workspace",
      })
    );

    expect(mocks.clear)
      .not.toHaveBeenCalled();

    expect(mocks.dispatch)
      .not.toHaveBeenCalled();

    expect(mocks.replace)
      .not.toHaveBeenCalled();

    await act(async () => {
      pending.resolve();
    });

    expect(mocks.clear)
      .toHaveBeenCalledTimes(1);

    expect(mocks.replace)
      .toHaveBeenCalledWith(
        "/login?selectWorkspace=true"
      );
  });

  it("should display workspace switching errors", async () => {
    mocks.cancelQueries.mockRejectedValueOnce(
      new Error("Query cancellation failed")
    );

    render(<SessionControls />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Switch workspace",
      })
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Unable to switch workspace."
      );

    expect(mocks.clear)
      .not.toHaveBeenCalled();

    expect(mocks.dispatch)
      .not.toHaveBeenCalled();

    expect(mocks.replace)
      .not.toHaveBeenCalled();
  });

  it("should disable controls during workspace switching", async () => {
    const pending = deferred();

    mocks.cancelQueries.mockReturnValueOnce(
      pending.promise
    );

    render(<SessionControls />);

    const switchWorkspace = screen.getByRole("button", {
      name: "Switch workspace",
    });

    const signOut = screen.getByRole("button", {
      name: "Sign Out",
    });

    fireEvent.click(switchWorkspace);

    expect(switchWorkspace).toBeDisabled();

    expect(signOut).toBeDisabled();

    await act(async () => {
      pending.resolve();
    });

    expect(switchWorkspace).toBeEnabled();

    expect(signOut).toBeEnabled();
  });

  it("should clear previous errors on successful retry", async () => {
    mocks.logout.mockRejectedValueOnce(
      new Error("Temporary failure")
    );

    render(<SessionControls />);

    const button = screen.getByRole("button", {
      name: "Sign Out",
    });

    fireEvent.click(button);

    expect(await screen.findByRole("alert"))
      .toBeInTheDocument();

    fireEvent.click(button);

    await waitFor(() => {
      expect(mocks.replace)
        .toHaveBeenCalledWith("/login");

      expect(screen.queryByRole("alert"))
        .not.toBeInTheDocument();
    });
  });
});