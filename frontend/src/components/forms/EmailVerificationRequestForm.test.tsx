import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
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
  requestEmailVerification: vi.fn(),
  resendEmailVerification: vi.fn(),
}));
import { ApiError } from "@/lib/api-client";
import {
  requestEmailVerification,
  resendEmailVerification,
} from "@/services/email-verification.service";
import EmailVerificationRequestForm
  from "./EmailVerificationRequestForm";
const email = "user@example.com";
function fillEmail(value = email) {
  fireEvent.change(
    screen.getByLabelText("Email address"),
    {
      target: { value },
    }
  );
}
function submitRequest() {
  fireEvent.click(
    screen.getByRole("button", {
      name: "Send verification link",
    })
  );
}
async function openInbox() {
  fillEmail();
  submitRequest();
  await screen.findByRole("heading", {
    name: "Check your inbox",
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requestEmailVerification)
    .mockResolvedValue(undefined);
  vi.mocked(resendEmailVerification)
    .mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
describe("EmailVerificationRequestForm", () => {
  it("renders the email-only signup form", () => {
    render(<EmailVerificationRequestForm />);
    expect(
      screen.getByLabelText("Email address")
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Password")
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Sign in" })
    ).toHaveAttribute("href", "/login");
  });
  it("rejects an empty email", async () => {
    render(<EmailVerificationRequestForm />);
    submitRequest();
    expect(
      await screen.findByRole("alert")
    ).toBeInTheDocument();
    expect(requestEmailVerification)
      .not.toHaveBeenCalled();
  });
  it("rejects an invalid email", async () => {
    render(<EmailVerificationRequestForm />);
    fillEmail("invalid");
    submitRequest();
    expect(
      await screen.findByRole("alert")
    ).toBeInTheDocument();
    expect(requestEmailVerification)
      .not.toHaveBeenCalled();
  });
  it("normalizes email before submission", async () => {
    render(<EmailVerificationRequestForm />);
    fillEmail("USER@EXAMPLE.COM");
    submitRequest();
    await waitFor(() => {
      expect(requestEmailVerification)
        .toHaveBeenCalledWith(email);
    });
    expect(
      await screen.findByRole("heading", {
        name: "Check your inbox",
      })
    ).toBeInTheDocument();
  });
  it("shows a generic inbox confirmation", async () => {
    render(<EmailVerificationRequestForm />);
    await openInbox();
    expect(
      screen.getByText(email)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/If eligible, a verification email/)
    ).toBeInTheDocument();
  });
  it("disables resend during the cooldown", async () => {
    render(<EmailVerificationRequestForm />);
    await openInbox();
    const button = screen.getByRole("button", {
      name: /Resend email in/,
    });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(resendEmailVerification)
      .not.toHaveBeenCalled();
  });
  it("allows resend after 60 seconds", async () => {
    vi.useFakeTimers();
    render(<EmailVerificationRequestForm />);
    fillEmail();
    await act(async () => {
      submitRequest();
    });
    expect(
      screen.getByRole("button", {
        name: "Resend email in 60s",
      })
    ).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });
    const resend = screen.getByRole("button", {
      name: "Resend verification email",
    });
    expect(resend).toBeEnabled();
    await act(async () => {
      fireEvent.click(resend);
    });
    expect(resendEmailVerification)
      .toHaveBeenCalledWith(email);
    expect(
      screen.getByRole("button", {
        name: "Resend email in 60s",
      })
    ).toBeDisabled();
  });
  it("allows changing the email address", async () => {
    render(<EmailVerificationRequestForm />);
    await openInbox();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Change email address",
      })
    );
    expect(
      screen.getByLabelText("Email address")
    ).toHaveValue(email);
  });
  it("handles rate limiting", async () => {
    vi.mocked(requestEmailVerification)
      .mockRejectedValueOnce(
        new ApiError(
          "Rate limited",
          429,
          "AUTH_RATE_LIMIT_EXCEEDED"
        )
      );
    render(<EmailVerificationRequestForm />);
    fillEmail();
    submitRequest();
    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Too many attempts");
  });
  it("handles unavailable email verification", async () => {
    vi.mocked(requestEmailVerification)
      .mockRejectedValueOnce(
        new ApiError(
          "Unavailable",
          503,
          "EMAIL_VERIFICATION_UNAVAILABLE"
        )
      );
    render(<EmailVerificationRequestForm />);
    fillEmail();
    submitRequest();
    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("temporarily unavailable");
  });
  it("handles unexpected errors", async () => {
    vi.mocked(requestEmailVerification)
      .mockRejectedValueOnce(new Error("Network failure"));
    render(<EmailVerificationRequestForm />);
    fillEmail();
    submitRequest();
    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Unable to process your request");
  });
  it("prevents duplicate pending submissions", async () => {
    let finish!: () => void;
    vi.mocked(requestEmailVerification)
      .mockImplementationOnce(
        () => new Promise<void>((resolve) => {
          finish = resolve;
        })
      );
    render(<EmailVerificationRequestForm />);
    fillEmail();
    submitRequest();
    const button = screen.getByRole("button", {
      name: "Sending...",
    });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(requestEmailVerification)
      .toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
    });
    expect(
      screen.getByRole("heading", {
        name: "Check your inbox",
      })
    ).toBeInTheDocument();
  });
});
