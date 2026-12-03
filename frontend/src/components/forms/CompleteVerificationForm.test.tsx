import {
  act,
  cleanup,
  fireEvent,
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
vi.mock("@/lib/api-client", () => ({
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      public readonly statusCode: number,
      public readonly code: string
    ) {
      super(message);
      this.name = "ApiError";
    }
  },
}));
vi.mock("@/services/email-verification.service", () => ({
  completeEmailVerification: vi.fn(),
}));
import { ApiError } from "@/lib/api-client";
import {
  completeEmailVerification,
} from "@/services/email-verification.service";
import CompleteVerificationForm
  from "./CompleteVerificationForm";
const token = "a".repeat(64);
const password = "Secure-Password-2026";
function fillForm(
  confirmation = password,
  name = "Example User"
) {
  fireEvent.change(
    screen.getByLabelText("Full name"),
    { target: { value: name } }
  );
  fireEvent.change(
    screen.getByLabelText("Password", { exact: true }),
    { target: { value: password } }
  );
  fireEvent.change(
    screen.getByLabelText("Confirm password", { exact: true }),
    { target: { value: confirmation } }
  );
}
function submitForm() {
  fireEvent.click(
    screen.getByRole("button", {
      name: "Create account",
    })
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(completeEmailVerification)
    .mockResolvedValue(undefined);
});
afterEach(cleanup);
describe("CompleteVerificationForm", () => {
  it("renders account completion fields", () => {
    render(<CompleteVerificationForm token={token} />);
    expect(screen.getByLabelText("Full name"))
      .toBeInTheDocument();
    expect(
      screen.getByLabelText("Password", { exact: true })
    ).toHaveAttribute("type", "password");
    expect(
      screen.getByLabelText("Confirm password", { exact: true })
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Email address"))
      .not.toBeInTheDocument();
  });
  it("rejects empty fields", () => {
    render(<CompleteVerificationForm token={token} />);
    submitForm();
    expect(screen.getAllByRole("alert").length)
      .toBeGreaterThan(0);
    expect(completeEmailVerification)
      .not.toHaveBeenCalled();
  });
  it("rejects mismatched passwords", () => {
    render(<CompleteVerificationForm token={token} />);
    fillForm("Different-Password-2026");
    submitForm();
    expect(screen.getByRole("alert"))
      .toHaveTextContent("Passwords do not match");
    expect(completeEmailVerification)
      .not.toHaveBeenCalled();
  });
  it("rejects short passwords", () => {
    render(<CompleteVerificationForm token={token} />);
    fillForm("short");
    fireEvent.change(
      screen.getByLabelText("Password", { exact: true }),
      { target: { value: "short" } }
    );
    submitForm();
    expect(screen.getByRole("alert"))
      .toHaveTextContent("at least 15 characters");
    expect(completeEmailVerification)
      .not.toHaveBeenCalled();
  });
  it("toggles password visibility", () => {
    render(<CompleteVerificationForm token={token} />);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Show password",
      })
    );
    expect(
      screen.getByLabelText("Password", { exact: true })
    ).toHaveAttribute("type", "text");
    fireEvent.click(
      screen.getByRole("button", {
        name: "Hide password",
      })
    );
    expect(
      screen.getByLabelText("Password", { exact: true })
    ).toHaveAttribute("type", "password");
  });
  it("toggles confirmation visibility", () => {
    render(<CompleteVerificationForm token={token} />);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Show confirmation password",
      })
    );
    expect(
      screen.getByLabelText("Confirm password", { exact: true })
    ).toHaveAttribute("type", "text");
  });
  it("submits only authorized account fields", async () => {
    render(<CompleteVerificationForm token={token} />);
    fillForm(password, " Example User ");
    submitForm();
    await screen.findByRole("status");
    expect(completeEmailVerification)
      .toHaveBeenCalledExactlyOnceWith({
        token,
        name: "Example User",
        password,
      });
  });
  it("shows success and login navigation", async () => {
    render(<CompleteVerificationForm token={token} />);
    fillForm();
    submitForm();
    expect(await screen.findByRole("status"))
      .toHaveTextContent("Account created successfully");
    expect(
      screen.getByRole("link", {
        name: "Continue to sign in",
      })
    ).toHaveAttribute("href", "/login");
  });
  it.each([
    "INVALID_EMAIL_VERIFICATION_TOKEN",
    "EMAIL_VERIFICATION_FAILED",
  ])("handles invalid verification: %s", async (code) => {
    vi.mocked(completeEmailVerification)
      .mockRejectedValueOnce(
        new ApiError("Invalid link", 400, code)
      );
    render(<CompleteVerificationForm token={token} />);
    fillForm();
    submitForm();
    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Invalid or expired verification link"
      );
    expect(
      screen.getByRole("link", {
        name: "Request a new verification link",
      })
    ).toHaveAttribute("href", "/register");
    expect(screen.queryByLabelText("Full name"))
      .not.toBeInTheDocument();
  });
  it("handles rate limiting", async () => {
    vi.mocked(completeEmailVerification)
      .mockRejectedValueOnce(
        new ApiError(
          "Rate limited",
          429,
          "AUTH_RATE_LIMIT_EXCEEDED"
        )
      );
    render(<CompleteVerificationForm token={token} />);
    fillForm();
    submitForm();
    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Too many attempts");
  });
  it("handles unexpected errors safely", async () => {
    vi.mocked(completeEmailVerification)
      .mockRejectedValueOnce(
        new Error("Sensitive internal error")
      );
    render(<CompleteVerificationForm token={token} />);
    fillForm();
    submitForm();
    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Unable to complete your account");
    expect(screen.queryByText("Sensitive internal error"))
      .not.toBeInTheDocument();
  });
  it("prevents duplicate pending submissions", async () => {
    let finish!: () => void;
    vi.mocked(completeEmailVerification)
      .mockImplementationOnce(
        () => new Promise<void>((resolve) => {
          finish = resolve;
        })
      );
    render(<CompleteVerificationForm token={token} />);
    fillForm();
    submitForm();
    const button = screen.getByRole("button", {
      name: "Creating account...",
    });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(completeEmailVerification)
      .toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
    });
    expect(screen.getByRole("status"))
      .toHaveTextContent("Account created successfully");
  });
});
