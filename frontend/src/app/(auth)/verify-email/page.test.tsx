import { StrictMode } from "react";
import {
  cleanup,
  render,
  screen,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { ReactNode } from "react";
vi.mock("@/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));
vi.mock("@/components/layout/AuthLayout", () => ({
  AuthLayout: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));
vi.mock(
  "@/components/forms/CompleteVerificationForm",
  () => ({
    default: ({ token }: { token: string }) => (
      <div data-testid="completion-form">
        {token === "a".repeat(64)
          ? "Valid token received"
          : "Unexpected token"}
      </div>
    ),
  })
);
import { useAuth } from "@/hooks/useAuth";
import VerifyEmailPage from "./page";
const token = "a".repeat(64);
function setAuthStatus(
  status: ReturnType<typeof useAuth>["status"]
) {
  vi.mocked(useAuth).mockReturnValue({
    status,
  } as ReturnType<typeof useAuth>);
}
beforeEach(() => {
  vi.resetAllMocks();
  setAuthStatus("unauthenticated");
  window.history.replaceState(
    null,
    "",
    "/verify-email"
  );
});
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});
describe("VerifyEmailPage", () => {
  it("extracts a valid verification token", async () => {
    window.history.replaceState(
      null,
      "",
      `/verify-email#token=${token}`
    );
    render(<VerifyEmailPage />);
    expect(
      await screen.findByTestId("completion-form")
    ).toHaveTextContent("Valid token received");
  });
  it("removes the token from the browser URL", async () => {
    window.history.replaceState(
      null,
      "",
      `/verify-email#token=${token}`
    );
    render(<VerifyEmailPage />);
    await screen.findByTestId("completion-form");
    expect(window.location.hash).toBe("");
    expect(window.location.pathname).toBe("/verify-email");
  });
  it("handles React Strict Mode correctly", async () => {
    window.history.replaceState(
      null,
      "",
      `/verify-email#token=${token}`
    );
    render(
      <StrictMode>
        <VerifyEmailPage />
      </StrictMode>
    );
    expect(
      await screen.findByTestId("completion-form")
    ).toHaveTextContent("Valid token received");
    expect(window.location.hash).toBe("");
  });
  it("rejects missing verification tokens", async () => {
    render(<VerifyEmailPage />);
    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Invalid or missing verification link"
      );
    expect(screen.queryByTestId("completion-form"))
      .not.toBeInTheDocument();
  });
  it("rejects malformed verification tokens", async () => {
    window.history.replaceState(
      null,
      "",
      "/verify-email#token=invalid"
    );
    render(<VerifyEmailPage />);
    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Invalid or missing");
    expect(window.location.hash).toBe("");
  });
  it("rejects tokens supplied through query parameters", async () => {
    window.history.replaceState(
      null,
      "",
      `/verify-email?token=${token}`
    );
    render(<VerifyEmailPage />);
    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Invalid or missing");
    expect(screen.queryByTestId("completion-form"))
      .not.toBeInTheDocument();
  });
  it("does not allow registration while signed in", async () => {
    setAuthStatus("authenticated");
    window.history.replaceState(
      null,
      "",
      `/verify-email#token=${token}`
    );
    render(<VerifyEmailPage />);
    expect(
      await screen.findByText("You are already signed in.")
    ).toBeInTheDocument();
    expect(screen.queryByTestId("completion-form"))
      .not.toBeInTheDocument();
  });
  it("blocks registration when session restoration fails", async () => {
    setAuthStatus("unavailable");
    render(<VerifyEmailPage />);
    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Unable to restore your session");
    expect(screen.queryByTestId("completion-form"))
      .not.toBeInTheDocument();
  });
});
