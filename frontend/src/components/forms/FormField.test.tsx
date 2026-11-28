import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import FormField from "@/components/forms/FormField";

describe("FormField Component", () => {
  it("renders the correct label", () => {
    render(
      <FormField id="email" label="Email Address">
        <input id="email" />
      </FormField>
    );

    expect(
      screen.getByText("Email Address")
    ).toBeInTheDocument();
  });

  it("renders the child input", () => {
    render(
      <FormField id="email" label="Email Address">
        <input id="email" type="email" />
      </FormField>
    );

    expect(
      screen.getByRole("textbox")
    ).toBeInTheDocument();
  });

  it("correctly associates the label with the input", () => {
    render(
      <FormField id="email" label="Email Address">
        <input id="email" />
      </FormField>
    );

    expect(
      screen.getByLabelText("Email Address")
    ).toHaveAttribute("id", "email");
  });

  it("displays the required field indicator", () => {
    render(
      <FormField id="email" label="Email Address" required>
        <input id="email" required />
      </FormField>
    );

    expect(screen.getByText("*")).toBeInTheDocument();
  });

  it("displays an accessible error message", () => {
    render(
      <FormField
        id="email"
        label="Email Address"
        error="Email is required"
      >
        <input id="email" />
      </FormField>
    );

    const error = screen.getByRole("alert");

    expect(error).toHaveTextContent("Email is required");
    expect(error).toHaveAttribute("id", "email-error");
  });

  it("does not display an error when none exists", () => {
    render(
      <FormField id="email" label="Email Address">
        <input id="email" />
      </FormField>
    );

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();
  });
});