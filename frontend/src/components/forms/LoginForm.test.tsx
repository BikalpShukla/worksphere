import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LoginForm from "@/components/forms/LoginForm";

describe("LoginForm Component", () => {
  it("renders all login form fields", () => {
    render(<LoginForm onSubmit={vi.fn()} />);

    expect(
      screen.getByLabelText(/Email Address/i)
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText(/Password/i)
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Sign In" })
    ).toBeInTheDocument();
  });

  it("displays validation errors for empty fields", async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();

    render(<LoginForm onSubmit={handleSubmit} />);

    await user.click(
      screen.getByRole("button", { name: "Sign In" })
    );

    expect(
      await screen.findByText("Email is required")
    ).toBeInTheDocument();

    expect(
      await screen.findByText("Password is required")
    ).toBeInTheDocument();

    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it("rejects an invalid email address", async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();

    render(<LoginForm onSubmit={handleSubmit} />);

    await user.type(
      screen.getByLabelText(/Email Address/i),
      "invalid-email"
    );

    await user.type(
      screen.getByLabelText(/Password/i),
      "Password123"
    );

    await user.click(
      screen.getByRole("button", { name: "Sign In" })
    );

    expect(
      await screen.findByText("Enter a valid email address")
    ).toBeInTheDocument();

    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it("rejects submission when password is missing", async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();

    render(<LoginForm onSubmit={handleSubmit} />);

    await user.type(
      screen.getByLabelText(/Email Address/i),
      "user@example.com"
    );

    await user.click(
      screen.getByRole("button", { name: "Sign In" })
    );

    expect(
      await screen.findByText("Password is required")
    ).toBeInTheDocument();

    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it("submits valid login data", async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();

    render(<LoginForm onSubmit={handleSubmit} />);

    await user.type(
      screen.getByLabelText(/Email Address/i),
      "user@example.com"
    );

    await user.type(
      screen.getByLabelText(/Password/i),
      "Password123"
    );

    await user.click(
      screen.getByRole("button", { name: "Sign In" })
    );

    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledTimes(1);
    });

    expect(handleSubmit.mock.calls[0][0]).toEqual({
      email: "user@example.com",
      password: "Password123",
    });
  });

  it("supports keyboard navigation", async () => {
    const user = userEvent.setup();

    render(<LoginForm onSubmit={vi.fn()} />);

    await user.tab();

    expect(
      screen.getByLabelText(/Email Address/i)
    ).toHaveFocus();

    await user.tab();

    expect(
      screen.getByLabelText(/Password/i)
    ).toHaveFocus();

    await user.tab();

    expect(
      screen.getByRole("button", { name: "Sign In" })
    ).toHaveFocus();
  });

  it("displays an error when login submission fails", async () => {
    const user = userEvent.setup();

    const handleSubmit = vi.fn().mockRejectedValue(
      new Error("Network error")
    );

    render(<LoginForm onSubmit={handleSubmit} />);

    await user.type(
      screen.getByLabelText(/Email Address/i),
      "user@example.com"
    );

    await user.type(
      screen.getByLabelText(/Password/i),
      "Password123"
    );

    await user.click(
      screen.getByRole("button", { name: "Sign In" })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Unable to sign in. Please try again."
    );

    expect(handleSubmit).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Sign In" })
      ).toBeEnabled();
    });
  });
});