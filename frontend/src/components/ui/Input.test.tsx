import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Input from "@/components/ui/Input";

describe("Input Component", () => {
  it("renders the input with a placeholder", () => {
    render(<Input placeholder="Enter your email" />);

    expect(
      screen.getByPlaceholderText("Enter your email")
    ).toBeInTheDocument();
  });

  it("allows the user to type a value", async () => {
    const user = userEvent.setup();

    render(<Input placeholder="Enter your name" />);

    const input = screen.getByPlaceholderText("Enter your name");

    await user.type(input, "Test User");

    expect(input).toHaveValue("Test User");
  });

  it("disables the input when disabled is true", () => {
    render(<Input disabled />);

    expect(screen.getByRole("textbox")).toBeDisabled();
  });

  it("marks the input as invalid when an error exists", () => {
    render(<Input error="Email is required" />);

    expect(screen.getByRole("textbox")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
  });

  it("renders a password input correctly", () => {
    render(
      <Input
        type="password"
        placeholder="Enter your password"
      />
    );

    expect(
      screen.getByPlaceholderText("Enter your password")
    ).toHaveAttribute("type", "password");
  });
});